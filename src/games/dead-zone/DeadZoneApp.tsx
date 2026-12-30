import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { HandFistIcon, ArrowClockwiseIcon, ArrowCounterClockwiseIcon, ArrowLeftIcon, AsteriskIcon, BackpackIcon, BarricadeIcon, BedIcon, BellRingingIcon, BinocularsIcon, CarIcon, CheckIcon, ClockIcon, CloudFogIcon, CloudLightningIcon, CloudRainIcon, CrosshairIcon, CrosshairSimpleIcon, DoorIcon, FloppyDiskIcon, GarageIcon, GasPumpIcon, HammerIcon, HandGrabbingIcon, HardHatIcon, HashIcon, LightningIcon, LadderIcon, LockIcon, NoteIcon, PauseIcon, MoonIcon, PlantIcon, PlugsConnectedIcon, PersonSimpleRunIcon, SkullIcon, SunHorizonIcon, SunIcon, ToolboxIcon, TrashIcon, WallIcon, WarehouseIcon, WarningCircleIcon, WrenchIcon, XIcon } from '@phosphor-icons/react';
import type { GameProps } from '../../platform/types';
import { PauseDialog } from '../../shared/kit/PauseDialog';
import { useAutoPause } from '../../shared/kit/useAutoPause';
import { isKitDialogOpen } from '../../shared/kit/GameDialog';
import { haptic } from '../../shared/kit/haptics';
import { prefersReducedMotion, settingsStore, useSettingsValue } from '../../shared/kit/settings';
import { useRecords } from '../../platform/meta/api';
import { usePlayClock } from '../../shared/kit/usePlayClock';
import { usePlayReport } from '../../shared/kit/usePlayReport';
import { objectParticle, subjectParticle } from '../../shared/korean';
import { BUILD, CAMERA, COMBAT, DAY, FACILITY, FATIGUE, HERD, INDOOR, INTERACT, MAP, MAX_STEP, NOISE, PLAYER, RESCUE, SAVE, SIPHON, SLEEP, VEHICLE, SUPPLY, WEATHER } from './config';
import { clockText, dayOf, lightAt, minuteOfDay, nextAt, nightOf, PHASE_LABEL, phaseOf, timeText, type DayPhase } from './daynight';
import { canvasScale, setHudZoom, sizeOf } from './elementSize';
import { crossesSolid, DiagonalLatch, keyboardMove, newPlayer, overlapsAt, resolveSolids, screenToWorld, seatedStep, SolidGrid, step, type Player } from './engine';
import { addToBag, countItem, Expedition, isHold, type Action, type Bag, type SearchEvent } from './explore';
import { aimed, ammoState, canReload, cancelReload, gunAutoAim, GUNS, newFirearm, OPTICS, PARTS, pelletDirs, pullTrigger, releaseTrigger, startReload, tickFirearm, type Firearm, type GunSpec, type OpticId } from './guns';
import { herdPlan } from './herd';
import { BOSS, bossDef, BOSSES, knownBosses, laneReach, telegraphOf, type BossId } from './boss';
import { Horde, nameOf, SHELTER_CENTER, type HordeEvent } from './horde';
import { itemInfo, ITEMS, type ItemId, type Stack, type Wear } from './items';
import type { Lootable, Note } from './loot';
import { drawInterior, mapPoint, MapPainter, type MapExtras } from './minimap';
import { Indoors, stepTransition, type DoorAction, type DoorRuntime, type IndoorEvent, type Interior, type Transition } from './indoor';
import { refillGround, scatterGround } from './ground';
import { guardSpots, SupplyDrops, supplyGuards, supplyId, supplySites, supplySolid, type SupplyEvent } from './supply';
import { ALL_LOOTABLES, DOOR_PREFIX, exteriorDoorAt, OUTDOOR_LOOTABLES, SEARCHABLE_ALL, type BuildingId } from './interiors';
import { SHELTER_CLEAR } from './shelterHome';
import { region, regionAt, WORLD_HALF, type RegionId } from './regions';
import { roundOf, weekOf } from './restock';
import { NavGrid } from './nav';
import { ConfirmDialog, DeathDialog, MapDialog, NoteDialog, RescueDialog, SleepDialog, StorageDialog, type MapZoom, type SleepOption } from './panels';
import { BagDialog, draggedOf, isDragged, type BagActions, type BagHandle } from './bagDialog';
import { BossBar, CastRing, Compass, KillFeed, NearList, StatusBar, type BossBarHandle, type CastHandle, type CompassHandle, type CompassMark, type Kill } from './combatHud';
import { bearingTo, dirName } from './compass';
import { byKind, sameRows, type NearRow } from './nearby';
import { drawThumbs } from './art/thumbs';
import { ItemIcon } from './itemIcon';
import { listenSecondTaps, tapHandlers } from './tap';
import { TouchStick } from './touchStick';
import { FullscreenButton } from './fullscreen';
import { BATTERY_ITEM, FLASHLIGHT, hasTorch, newTorch, tickTorch, toggleTorch, torchExposure, torchLit, torchPercent, torchPower, type Torch, type TorchEvent } from './flashlight';
import { assignQuick, autoQuick, clearQuick, isQuickWeapon, newQuickSlots, pruneQuick, quickAction, quickCount, type QuickSlots } from './quickslots';
import type { RescueView } from './art/rescueArt';
import { bossNames, HELI_SOLID, Rescue, waveSpots, type RescueEvent } from './rescue';
import { NightRaids, raidKinds, raidMixText, raidStatusText, type RaidEvent } from './raid';
import { parseTextSize, TEXT_SIZE_LABEL, TEXT_SIZES, type TextSize, hudScale } from './textSize';
import { hasMedicine, healedTo, pickMedicine, tickBoost, treatMoveMul } from './healing';
import { footfall, GUN_KILL, hitFeel, hurtSide, QUIET_RATE, ramShake, SHAKE_GAIN, shakeLevel, SHOT_FEEL } from './feel';
import { goalDone, goalOf, parseGuide, sameGoal, type Goal, type GoalState } from './goals';
import { crowdKinds, crowdSize, LEVELS, parseLevel, type Level } from './difficulty';
import { DifficultyRow, FirstKeys, GoalCard, GuidePicker, HelpDialog } from './guide';
import { L, LANG, LANG_LABEL, LANGS, pickLang } from './lang';
import { DirRepeat, focusStep, keyOfCode, PAD_LAYOUT, padBusy, padGlyph, pickPad, readPad, stickDir, type PadAction, type PadButton, type PadRead } from './gamepad';
import { CHOICE_LABEL, parseQualityChoice, QUALITY_CHOICES, type QualityChoice } from './quality';
import { hordeSeed, makeSave, playedText, restoreRun, savedAtText, summarize, type RestoredRun, type SaveData } from './save';
import { openSaveStore, type LoadResult, type SaveStatus, type SaveStore } from './saveStore';
import { applyEquipment, attachPart, autoAttach, bagSize, breaksUse, canMount, detachPart, partsOf, capOf, dropFromBag, durabilityOf, equipFromBag, gunOf, loadMagazine, maxDurability, newEquipment, startUse, takeOff, tickUse, unequip, wearWeapon, weaponOf, type Equipment, type Using, takeFromSlot } from './inventory';
import { addFatigue, FATIGUE_LABEL, FATIGUE_TEXT, fatigueLevel, NEED_LABEL, NEED_TEXT, restStamina, staminaCap, tickFatigue, tickSleep, tickSurvival, workMul, type FatigueEvent, type NeedEvent } from './survival';
import { DeadZoneScene } from './scene';
import { facilityAction, facilityText, isFacility, type FacilityAction } from './facilities';
import { Guards, type GuardEvent } from './guard';
import { applyMod, CAR_MOD_INFO, modOptions, type CarMod } from './carMods';
import { fillOne, siphonBlock, Wrecks, type Wreck } from './siphon';
import { tidied, unload } from './stash';
import { BUILD_GROUPS, BUILD_MATERIALS, costText, footprint, GUARD_ORDER, KIT_ORDER, kitOf, lackText, missingItems, repairPlan, Shelter, SHELTER_AREA, SHELTER_STAGES, snap, STRUCTURE_ORDER, STRUCTURES, transfer, YARD_ORDER, type PlaceCheck, type Structure, type StructureKind } from './shelter';
import { craft, craftCheck, recipeOf, repairWeapon, weaponAt, weaponRepair, type RecipeId, type WeaponRef } from './crafting';
import { EngineLoop, HEAR_FAR, HEAR_NEAR, sound, type DeadZoneSound } from './sound';
import { Ambience } from './ambience';
import { AMBIENCE_GAIN, AMBIENCE_LABEL, AMBIENCE_LEVELS, ambientMix, distanceGain, easeTension, nextAmbient, nextNote, parseAmbience, pulseGap, soundPan, tensionOf, type AmbienceLevel } from './soundscape';
import { weatherAt, WEATHER_LABEL, WEATHER_NEWS, weatherLight, weatherSenses, type WeatherKind } from './weather';
import { autoLanding, landing, THROW_ORDER, THROWS, Throws, tooClose, type ThrowEvent, type ThrowId } from './throwables';
import { canSwing, hurtPlayer, pressAttack, swingDirection, updateSwing, type WeaponId } from './weapons';
import { WeaponIcon as WeaponGlyph } from './weaponIcons';
import { BED, BED_CLEAR, buildWorld, type World } from './world';
import { girthOf, ZOMBIE_TYPES, type Zombie } from './zombies';
import {
  applyRepair, batteryState, carAction, carHudOf, drainable, drainCans, driveStep, exitSpot, fillCans, forceCar, hasWrench, hullOf, lowFuel, makeRoom, mapCars, newPumps, newVehicles, pourCans, pourPlan,
  pumpInto, pumpNear, repairOptions, sameCarHud, screenDrive, specOf, startEngine, stopEngine, unlockCar, VEHICLE_SPAWNS, vehicleAt, vehicleGrid, wrecked,
  type CarHud, type DriveEvent, type DriveInput, type DriveTouch, type MapCar, type Pump, type RepairKind, type Vehicle,
} from './vehicles';
import type { VehicleTab } from './vehicleUi';
import { EXPLORE_ZONES, TOWER_ZONE, zoneAt, zoneLabel } from './zones';
import { districtAt, type DistrictId } from './districts';
import { edgeSpot, hintDistance, landmarkHints, type ScreenBox } from './landmarkHints';
import './dead-zone.css';
import './battle.css';
import './touch.css';

/**
 * 차 화면(11단계)은 처음 화면을 가볍게 하려고 따로 묶었다. 계기판·운전 버튼은 판을 시작할 때 뒤에서 받아 두고(enter),
 * 차량 메뉴는 처음 열 때 받는다. 오는 사이(한 프레임 남짓)에는 비어 보일 뿐 운전은 키·입력 ref로 된다.
 */
/** 플랫폼 설정에서 이 게임 칸의 이름(게임 목록의 id와 같다). */
const GAME_ID = 'dead-zone';

const loadVehicleUi = () => import('./vehicleUi');
const VehicleHud = lazy(() => loadVehicleUi().then(m => ({ default: m.VehicleHud })));
const DriveControls = lazy(() => loadVehicleUi().then(m => ({ default: m.DriveControls })));
const VehicleDialog = lazy(() => import('./vehicleDialog'));
/** 제작 창(17단계)도 처음 열 때 받는다. */
const CraftDialog = lazy(() => import('./craftDialog'));

/** 게임이 듣는 키. 이 밖의 키는 브라우저에 그대로 둔다. */
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
/** 퀵슬롯 키(8단계). 건설 모드에서는 숫자 키가 구조물 고르기라 퀵슬롯으로 쓰지 않는다. */
const QUICK_KEYS: Record<string, number> = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 };

/**
 * 화면 계기판에 올리는 값(0.1초마다, 바뀐 것이 있을 때만).
 * canAttack: 한 번 휘두를 스태미나가 있는가(휴대폰 공격 버튼을 흐리게 한다). cap: 탈수·피로로 내려간 스태미나 상한.
 * fatigue: 피로(7단계, 올림).
 */
interface Hud {
  health: number; boost: number; healTo: number; medicine: ItemId | null; medicineN: number; healReady: boolean; stamina: number; winded: boolean; running: boolean; canAttack: boolean; zone: string;
  hunger: number; thirst: number; cap: number; weapon: string; weaponId: string; armor: string; fatigue: number;
  /** 손전등(15단계): 켜져 있으면 남은 양과 여분 건전지, 꺼져 있으면 빈 글. */
  torch: string; torchLow: boolean;
}
/**
 * 퀵슬롯 한 칸의 화면 값(8단계): 아이템, 보일 수, 든 무기인가, 내구도 비율(무기만, 0~1).
 */
interface QuickUi { item: ItemId | null; n: number; held: boolean; wear: number | null }
/**
 * 든 총의 화면 값(8단계): 탄창·예비 탄, 탄이 얼마 남았는지(ok·low·empty), 재장전 중인가, 이어 쏘는 총인가.
 */
interface GunUi { id: string; name: string; mag: number; max: number; reserve: number; state: 'ok' | 'low' | 'empty'; reloading: boolean; auto: boolean }
/**
 * 시계 칩(7단계): 날짜·시각·때와 오늘 밤 습격 사정. raidTone: warn(징후·경고 전) · danger(경고·습격 중).
 */
interface Sky { day: number; time: string; phase: DayPhase; weather: WeatherKind; raid: string; raidTone: '' | 'warn' | 'danger' }
/** 자는 중(7단계): 잠든 시각과 깰 시각(게임 분), 잠들 때의 수치(깰 때 얼마나 나아졌는지 알린다). */
interface Sleep { from: number; until: number; before: { fatigue: number; hunger: number; thirst: number } }
/** 잠을 깬 까닭: 다 잤다, 습격 경고, 맞았다, 좀비가 가까이 왔다, 깡통 줄이 울렸다(17단계), 스스로 일어났다. */
type WakeReason = 'rested' | 'raid' | 'hit' | 'near' | 'cans' | 'knock' | 'door' | 'user';
type Panel = 'bag' | 'map' | 'note' | 'storage' | 'sleep' | 'vehicle' | 'craft' | null;
/**
 * 상호작용 안내의 행동. use: 가방에서 고른 것을 쓰는 중(4단계). repair·rebuild·open·climb·descend: 쉘터 구조물(6단계).
 */
type PromptAction = Action | 'use' | 'repair' | 'rebuild' | 'open' | 'climb' | 'descend' | 'sleep'
  // 9단계: 건물 문. 들어가기·나가기, 문 열기·닫기, 사슬 끊기, 막힌 문.
  | 'enter' | 'exit' | 'doorOpen' | 'doorClose' | 'force' | 'barred'
  // 11단계: 차. 타기, 열쇠로 열기·억지로 열기·잠김, 차에 하는 일(붓기·수리…), 주유기에서 빈 통 채우기.
  | 'board' | 'carUnlock' | 'carForce' | 'carLocked' | 'carWork' | 'fill' | 'siphon'
  // 17단계: 작업대에서 제작 창 열기(하는 중에도 같은 이름).
  | 'craft'
  // 37단계: 무전기로 구조 부르기, 헬기에 타기.
  | 'radio' | 'escape'
  // 18단계: 쉘터 시설. 물 받기·필터 갈기·심기·거두기·켜고 끄기·주유, 아직 할 일이 없다(wait).
  | FacilityAction;
/** 손 닿는 문(9단계): 그 건물, 문, 할 일, 바깥 출입문인가. */
interface DoorTarget { it: Interior; door: DoorRuntime; action: DoorAction; outside: boolean }
/** 문에 하는 일(9단계): 열쇠로 열기(짧다)·사슬 끊기(길고 시끄럽다). 움직이거나 맞으면 그만둔다. */
interface DoorWork { building: BuildingId; door: string; kind: 'unlock' | 'force' | 'mend'; /** 부서진 것을 새로 막는 중인가(mend만). */ rebuild?: boolean; t: number; total: number; noiseT: number; outside: boolean }
/** 드나들기(9단계): 문이 열리고(INDOOR.openTime), 화면이 어두워지는 사이 자리를 옮기고(swapped), 다시 밝아진다. */
/**
 * 상호작용 안내: 무엇을(이름) 어떻게(행동) 할지, 하는 중인지. verb는 "먹는"·"감는" 같은 말. detail은 덧붙일 사정
 * (내구도·드는 재료), alt는 둘째 행동(R: 창고·감시탑을 고칠 때, altKey가 T면 차량 메뉴).
 */
/** 장착하지 못한 이유(equipSlot). 알림의 색을 이 글인지로 가린다. */
const EQUIP_FAIL = {
  swing: L('휘두르는 중에는 바꿀 수 없다', 'Cannot switch mid-swing'),
  notEquip: L('장착할 수 없는 물건이다', 'This cannot be equipped'),
  noRoom: L('짐이 넘쳐 이 배낭으로는 바꿀 수 없다. 가방을 조금 비우자.', 'Too much to carry for this backpack. Empty the bag a little.'),
};
const EQUIP_FAILS: readonly string[] = Object.values(EQUIP_FAIL);

interface Prompt { name: string; action: PromptAction; busy: boolean; verb?: string; detail?: string; alt?: string; altLabel?: string; altKey?: string }
/**
 * 차에 하는 일(11단계): 연료통 붓기·주유기로 넣기·빈 통 채우기·수리·열쇠로 열기·억지로 열기. 시간이 걸리고, 움직이거나 맞거나
 * 휘두르거나 쏘면 그만둔다. 재료·연료는 다 했을 때 쓴다. car는 그 차(빈 통 채우기는 없다), pump는 주유기, n은 통 수·리터.
 * 19단계: 버려진 차에서 연료 빼기(siphon, wreck은 그 차), 탈 수 있는 차에서 빼기(drain), 개조 달기(mod).
 */
interface CarWork { car: string | null; kind: 'pour' | 'pump' | 'fill' | 'repair' | 'unlock' | 'force' | 'siphon' | 'drain' | 'mod'; t: number; total: number; n: number; pump?: string; repair?: RepairKind; mod?: CarMod; wreck?: string; verb: string; noiseT: number }
/**
 * 작업대에서 하는 일(17단계): 만들기(left개를 이어서, 하나마다 재료를 쓰고 넣는다)나 무기 고치기. 움직이거나 맞거나 다른 일을
 * 하면 그만두고, 이미 다 만든 것은 남는다. bench는 그 작업대(부서지면 그만둔다).
 */
interface CraftWork { bench: string; recipe: RecipeId | null; weapon: { ref: WeaponRef; item: Stack['item']; dur: number; cap: number } | null; left: number; made: number; t: number; total: number; noiseT: number; verb: string; loud: boolean }
/** 손 닿는 차(11단계)와 할 일. */
interface CarTarget { v: Vehicle; dist: number }
/** 건설 모드에서 고른 것: 지을 구조물이나 철거. */
type BuildPick = StructureKind | 'demolish';
/** 건설 모드 화면 상태: 고른 것, 방향, 놓을 수 있는지와 못 놓는 까닭, 철거할 대상. */
interface BuildUi { kind: BuildPick; rot: number; ok: boolean; reason: string; target: string | null }
/** 감시탑 위에서 본 것: 둘레의 좀비 수, 가장 가까운 거리, 습격 무리 수. */
interface Watch { count: number; nearest: number | null; raiders: number }
interface FeedLine { id: number; text: string; tone: 'item' | 'info' | 'warn' | 'kill' | 'danger' }
/** 소식 줄을 몇 줄까지 두는가. 짧은 화면(낮은 세로 휴대폰·가로 휴대폰)은 3줄, 그 밖은 5줄(10단계). */
const FEED_MAX = 5;
const FEED_MAX_SHORT = 3;
const SHORT_SCREEN = '(max-width: 640px) and (max-height: 720px), (max-height: 520px)';
/** 소식 줄이 덮으면 안 되는 것: 퀵슬롯·조이스틱·조작 버튼·안내 띠·총 탄 표시·감시탑·건설 띠. */
const FEED_GUARDS = '.dz-qslot, .dz-stick-home, .dz-touch button, .dz-reload, .dz-ammo, .dz-prompt, .dz-watch, .dz-buildbar, .dz-carhud, .dz-drive button';
/** 랜드마크 안내가 덮으면 안 되는 것(14단계): 상태판·지도 칸·퀵슬롯·알림과, 알림이 피하는 것 모두(계기판·건설 창·터치 버튼). */
const MARK_GUARDS = `.dz-status, .dz-goal, .dz-side, .dz-mapcol, .dz-compass, .dz-quick, .dz-nearlist, .dz-feed li, ${FEED_GUARDS}`;
/**
 * 소식 줄이 그 아래의 조작에 닿지 않으려면 앞(오래된 것)에서 몇 줄을 빼야 하는가(10단계). 소식 줄과 가로로 겹치고 그보다 아래에서
 * 시작하는 조작의 가장 높은 윗변(8px 띄움)을 바닥으로 삼는다. 가장 새 줄은 남긴다(그 한 줄은 CSS가 두 줄로 자른다).
 */
function feedOverflow(ol: HTMLElement): number {
  const items = [...ol.children] as HTMLElement[];
  if (items.length < 2) return 0;
  const box = ol.getBoundingClientRect();
  let limit = window.innerHeight - 8;
  for (const el of (ol.closest('.dz-app') ?? document).querySelectorAll<HTMLElement>(FEED_GUARDS)) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.top <= box.top || r.right <= box.left || r.left >= box.right) continue;
    limit = Math.min(limit, r.top - 8);
  }
  const gap = parseFloat(getComputedStyle(ol).rowGap) || 0;
  let over = items[items.length - 1].getBoundingClientRect().bottom - limit, drop = 0;
  while (over > 0.5 && drop < items.length - 1) { over -= items[drop].getBoundingClientRect().height + gap; drop++; }
  return drop;
}
/** 가운데 위 알림 한 장(10단계 줄 세우기). */
interface Toast { id: number; label: string; text: string }
/** 기다리는 알림을 포함한 가운데 알림 줄의 길이(넘치면 오래된 것부터 버린다). */
const TOAST_QUEUE = 3;
/** 처치 기록을 몇 줄까지 두는가(28단계). */
const KILL_MAX = 4;
/** 목적지에 이만큼(m) 다가가면 다 온 것으로 보고 표시를 지운다. */
const MARK_NEAR = 5;
/** 쓰러졌을 때 보여 줄 이번 탐험의 기록. */
interface Over { cause: string; seconds: number; kills: number; searched: number; day: number }
/** 구조 헬기를 탔다(37단계). 헬기가 떠난 뒤(shown) 결과를 띄운다. */
interface Escape { level: Level; seconds: number; kills: number; searched: number; day: number; regions: number; times: number; shown: boolean }
/** 헬기에 타고 결과가 뜰 때까지(ms). 움직임을 줄이면 짧게. */
const ESCAPE_VIEW = 4200, ESCAPE_VIEW_SHORT = 700;
/** 헬기 소리가 들리는 거리(m). */
const HEAR_HELI = 90;
/**
 * 처음 화면에서 본 세이브(5단계). checking: 저장소를 읽는 중. ok면 이어하기를 보인다.
 * persistent: 브라우저를 닫아도 남는 저장소인가(시크릿 모드 등에서 막히면 false).
 */
type SaveInfo = (LoadResult | { status: 'checking' }) & { persistent?: boolean };
/** 확인을 받을 일: 새 탐험(저장을 지운다), 저장 지우기. */
type Confirm = 'new' | 'clear' | null;

const ACTION_LABEL: Record<PromptAction, string> = {
  search: L('뒤지기', 'Search'), read: L('읽기', 'Read'), unlock: L('열쇠로 열기', 'Unlock with key'), locked: L('잠김', 'Locked'), pickup: L('줍기', 'Pick up'), use: L('사용', 'Use'),
  repair: L('수리', 'Repair'), rebuild: L('다시 짓기', 'Rebuild'), open: L('열기', 'Open'), climb: L('오르기', 'Climb'), descend: L('내려가기', 'Climb down'), sleep: L('잠자기', 'Sleep'),
  enter: L('들어가기', 'Enter'), exit: L('나가기', 'Exit'), doorOpen: L('문 열기', 'Open door'), doorClose: L('문 닫기', 'Close door'), force: L('사슬 끊기', 'Break chain'), barred: L('막혀 있다', 'Barred'),
  board: L('탑승', 'Get in'), carUnlock: L('열쇠로 열기', 'Unlock with key'), carForce: L('억지로 열기', 'Force open'), carLocked: L('잠김', 'Locked'), carWork: L('작업', 'Work'), fill: L('연료통 채우기', 'Fill fuel cans'), siphon: L('연료 빼기', 'Siphon fuel'),
  craft: L('제작', 'Craft'), radio: L('구조 부르기', 'Call rescue'), escape: L('헬기에 타기', 'Board helicopter'),
  collect: L('물 받기', 'Collect water'), filter: L('필터 갈기', 'Change filter'), plant: L('심기', 'Plant'), harvest: L('거두기', 'Harvest'), powerOn: L('켜기', 'Turn on'), powerOff: L('끄기', 'Turn off'), refuel: L('주유', 'Refuel'), load: L('탄 넣기', 'Load ammo'), wait: L('기다리는 중', 'Waiting'),
};

/** 건설 창의 구조물 아이콘. 철거는 휴지통. */
const BUILD_ICON: Record<BuildPick, typeof WallIcon> = { fence: WallIcon, barricade: BarricadeIcon, gate: DoorIcon, storage: WarehouseIcon, watchtower: BinocularsIcon, workbench: ToolboxIcon, nailWall: HashIcon, spikeWall: AsteriskIcon, rainBarrel: CloudRainIcon, garden: PlantIcon, generator: PlugsConnectedIcon, garage: GarageIcon, shockWall: LightningIcon, turret: CrosshairIcon, canLine: BellRingingIcon, demolish: TrashIcon };
/** 건설 모드의 키: 1~6은 늘 짓는 것, Z·X·C·V는 시설과 차고(18·19단계), G·H는 전기로 지키는 것(40단계), 7~9는 작업대에서 만든 것, 0은 철거. */
const BUILD_KEYS: Record<string, BuildPick> = Object.fromEntries([...[...STRUCTURE_ORDER, ...KIT_ORDER].map((k, i) => [`Digit${i + 1}`, k]), ...YARD_ORDER.map((k, i) => [['KeyZ', 'KeyX', 'KeyC', 'KeyV'][i], k]), ...GUARD_ORDER.map((k, i) => [['KeyG', 'KeyH'][i], k]), ['Digit0', 'demolish']]);
/** 쓰는 동안 되풀이하는 소리(31단계)와 그 간격(초). 표에 없는 약은 감는 소리, 먹고 마시는 것은 다 썼을 때만 난다. */
const USE_SOUND: Partial<Record<ItemId, DeadZoneSound>> = { painkillers: 'pills', adrenaline: 'inject' };
const USE_BEAT = 0.8;
/** 깡통 경보 줄이 들리는 거리(m). 이보다 멀면 울려도 모른다. */
const HEAR_CANS = 45;
/** 발전기 도는 소리가 들리는 거리(m, 18단계). */
const GEN_HEAR = 24;
/** 자동 포탑의 총소리와 "탄이 떨어졌다"가 들리는 거리(m, 40단계). */
const TURRET_HEAR = 60;
/** 시설의 지금 사정. 포탑은 전기가 없으면 그것도 알린다(40단계). */
function facilityNote(s: Structure, shelter: Shelter) {
  return s.fac && isFacility(s.kind) ? `${facilityText(s.kind, s.fac, shelter.now)}${s.kind === 'turret' && !shelter.power() ? L(' · 전기가 없다', ' · No power') : ''}` : '';
}
/** 쉘터 가운데에서 본 쪽(네 방위). 북은 −z, 동은 +x. */
function shelterSide(x: number, z: number) {
  const dx = x - SHELTER_CENTER.x, dz = z - SHELTER_CENTER.z;
  return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? L('동쪽', 'east') : L('서쪽', 'west')) : dz > 0 ? L('남쪽', 'south') : L('북쪽', 'north');
}

/** 건설 모드를 열 수 있는 곳: 쉘터 구역과 그 둘레 몇 미터. */
function nearShelter(x: number, z: number) {
  const a = SHELTER_AREA, m = 6;
  return x > a.x0 - m && x < a.x1 + m && z > a.z0 - m && z < a.z1 + m;
}

/** 감시탑에서 내려설 자리: 사다리 쪽(돌리기 전 +z) 발치. */
function ladderFoot(s: Structure) {
  const a = s.rot * (Math.PI / 2), dz = STRUCTURES.watchtower.d / 2 + PLAYER.radius + 0.3;
  return { x: s.x + Math.sin(a) * dz, z: s.z + Math.cos(a) * dz };
}

function stackText(s: Stack) {
  return s.n > 1 ? `${ITEMS[s.item].name} ×${s.n}` : ITEMS[s.item].name;
}

/** 조준할 때 포인터가 화면 가운데에서 이만큼(바닥 m) 멀면 시야를 끝까지 내민다. */
const SIGHT_REACH = 8;

/** 계기판에 올릴 값. 허기·갈증은 올림해서 보인다(0.4가 0으로 보여 굶주림으로 착각하지 않게). 총을 들면 총 이름. */
function hudOf(p: Player, eq: Equipment, zone: string, torch: Torch, bag: Bag, using: Using | null): Hud {
  const w = weaponOf(eq), g = gunOf(eq);
  // 치료 칸(31단계): 지금 고를 약. 다치지 않았으면 가방의 첫 약을 흐리게 보인다.
  const at = pickMedicine(p, bag), med = bag[at] ?? bag.find(s => !!s && itemInfo(s.item).category === 'medical') ?? null, use = using ? itemInfo(using.item).use : undefined;
  return {
    health: Math.round(p.health), boost: Math.ceil(p.boost), healTo: use?.health ? Math.round(healedTo(p.health, use)) : 0, medicine: med?.item ?? null, medicineN: med ? countItem(bag, med.item) : 0, healReady: at >= 0, stamina: Math.round(p.stamina), winded: p.winded, running: p.running, canAttack: g ? true : canSwing(p, w), zone,
    hunger: Math.ceil(p.hunger), thirst: Math.ceil(p.thirst), cap: staminaCap(p), weapon: g ? g.name : w.name, weaponId: eq.weapon ?? 'fists', armor: [eq.head, eq.armor].flatMap(id => (id ? [ITEMS[id].name] : [])).join(' · '),
    fatigue: Math.ceil(p.fatigue),
    torch: torch.on ? L(`${torchPercent(torch)}% · 건전지 ${countItem(bag, BATTERY_ITEM)}`, `${torchPercent(torch)}% · Batteries ${countItem(bag, BATTERY_ITEM)}`) : '', torchLow: torch.on && torch.left <= FLASHLIGHT.low,
  };
}

/** 퀵슬롯 세 칸의 화면 값. */
function quickUiOf(slots: QuickSlots, bag: Bag, eq: Equipment, torch: Torch): QuickUi[] {
  return slots.map(item => {
    if (!item) return { item: null, n: 0, held: false, wear: null };
    // 손전등(15단계): 켜져 있으면 든 무기처럼 테두리를 밝히고, 막대는 넣은 건전지에 남은 양이다.
    if (itemInfo(item).torch) return { item, n: quickCount(bag, eq, item), held: torch.on, wear: torchPercent(torch) / 100 };
    const held = eq.weapon === item, max = maxDurability(item);
    // 내구도: 들고 있으면 그 자루, 아니면 가방의 첫 자루.
    const st = held ? eq.wear : bag.find(s => s?.item === item) ?? {};
    return { item, n: quickCount(bag, eq, item), held, wear: max ? durabilityOf(item, st) / max : null };
  });
}

/** 든 총의 화면 값(총이 아니면 null). */
function gunUiOf(eq: Equipment, bag: Bag, reloading: boolean): GunUi | null {
  const g = gunOf(eq);
  if (!g) return null;
  const mag = eq.wear.mag ?? 0;
  return { id: g.id, name: g.name, mag, max: g.mag, reserve: countItem(bag, g.ammo), state: ammoState(g, mag), reloading, auto: g.auto };
}

const sameQuick = (a: QuickUi[], b: QuickUi[]) => a.length === b.length && a.every((q, i) => q.item === b[i].item && q.n === b[i].n && q.held === b[i].held && q.wear === b[i].wear);
const sameGun = (a: GunUi | null, b: GunUi | null) => a === b || (!!a && !!b && a.id === b.id && a.mag === b.mag && a.max === b.max && a.reserve === b.reserve && a.state === b.state && a.reloading === b.reloading);

/** 시계 칩에 올릴 값(7단계). */
function skyOf(seed: number, clock: number, raids: NightRaids, raiders: number, rescue: Rescue): Sky {
  // 구조를 부르는 중이면 남은 시간이 먼저고, 내려앉은 헬기는 기다리므로 습격이 먼저다.
  const st = raids.plan.state, call = rescue.state === 'landed' && (st === 'coming' || st === 'warned' || st === 'active') ? '' : rescue.text();
  return {
    day: dayOf(clock), time: timeText(clock), phase: phaseOf(clock), weather: weatherAt(seed, clock).kind, raid: call || raidStatusText(raids.plan, raiders, timeText),
    raidTone: call ? (rescue.away > 0 ? 'danger' : 'warn') : st === 'warned' || st === 'active' ? 'danger' : st === 'coming' ? 'warn' : '',
  };
}

/** 몸이 침대에 손이 닿는가(침대 상자 가장자리까지의 거리). */
function bedDistance(x: number, z: number) {
  return Math.hypot(Math.max(Math.abs(x - BED.x) - BED.w / 2, 0), Math.max(Math.abs(z - BED.z) - BED.d / 2, 0));
}

/** 잘 때 몸이 서는 자리: 침대 동쪽 옆(장면은 침대 위에 눕힌다). 좀비는 이 자리를 노린다. */
const BEDSIDE = { x: BED.x + BED.w / 2 + PLAYER.radius + 0.3, z: BED.z };

/** 손이 닿는 침대 옆에 있는가. 안이면 쉘터 안의 침대(24단계), 밖이면 마당의 간이침대. */
function atBed(p: { x: number; z: number }, it: Interior | null): boolean {
  if (!it) return bedDistance(p.x, p.z) <= INTERACT.reach;
  const b = it.def.home?.bed;
  if (!b) return false;
  const x = p.x - it.def.ox, z = p.z - it.def.oz;
  return Math.hypot(Math.max(Math.abs(x - b.x) - b.w / 2, 0), Math.max(Math.abs(z - b.z) - b.d / 2, 0)) <= INTERACT.reach && it.canReach(p.x, p.z, { x: it.def.ox + b.x, z: it.def.oz + b.z, w: b.w, d: b.d });
}

/** 차가 있는 곳의 이름(11단계): 처음 자리 둘레면 그 자리 이름(쉘터 앞 길가 등), 몰고 가서 세웠으면 지금 있는 곳의 이름. */
function carPlace(v: Vehicle): string {
  const sp = VEHICLE_SPAWNS.find(s => s.id === v.id);
  return sp && Math.hypot(v.x - sp.x, v.z - sp.z) < 8 ? v.place : zoneLabel(zoneAt(v.x, v.z));
}

/** 걸어서 주유기에 손이 닿는 거리(주유기 가운데까지, 11단계). 차는 VEHICLE.pumpReach로 더 멀리서도 넣는다. */
const PUMP_REACH = 1.9;

/** 침대에서 고를 잠: 저녁·밤이면 "아침까지"(다음 해 뜰 때)를 맨 앞에, 그리고 2·4·8시간. */
function sleepOptions(clock: number): SleepOption[] {
  const m = minuteOfDay(clock), list: SleepOption[] = [];
  if (m >= DAY.sunset - 60 || m < DAY.sunrise - 30) {
    const until = nextAt(clock, DAY.sunrise);
    list.push({ id: 'morning', label: L('아침까지', 'Until morning'), until, wake: timeText(until), hours: (until - clock) / 60 });
  }
  for (const h of SLEEP.hours) list.push({ id: `h${h}`, label: L(`${h}시간`, `${h} hours`), until: clock + h * 60, wake: timeText(clock + h * 60), hours: h });
  return list;
}

/** 판마다 다른 상자 내용물·좀비 자리(같은 판 안에서는 늘 같다). */
function newSeed() {
  return (Date.now() ^ 0x9e3779b9) >>> 0;
}

/** 새 탐험의 판: 처음 자리, 새 시드, 새 좀비 무리. 이어하기(restoreRun)와 같은 모양이다. */
function freshRun(world: World, grid: SolidGrid, nav: NavGrid): RestoredRun {
  // 7단계: 1일차 아침에서, 깨어 있고, 밤 습격은 판 시드로 정한다.
  const seed = newSeed();
  const exp = new Expedition(ALL_LOOTABLES, seed, world.half);
  const horde = new Horde(world, grid, nav, hordeSeed(seed));
  // 구조물 없이 시작한다(좀비 길찾기 격자의 구조물 칸도 비운다). 무리가 쉘터를 알게 붙인다.
  const shelter = new Shelter(nav);
  horde.host = shelter;
  horde.populate(world.spawn.x, world.spawn.z, []);
  const p = newPlayer(world), eq = newEquipment();
  applyEquipment(p, eq);
  // 9단계: 건물 안(문은 처음 상태, 좀비는 처음 들어갈 때 세운다).
  const indoors = new Indoors(world, horde, seed);
  const vehicles = newVehicles(seed);
  indoors.link(exp, vehicles);
  // 27단계: 집 안과 길가의 바닥에 총·탄약·장비를 놓는다.
  exp.scatter(scatterGround(seed, world, grid), refillGround);
  // 29단계: 보급품 투하(시각과 자리는 판 시드로 정한다).
  const supply = new SupplyDrops(seed, supplySites(world, grid, nav));
  // 11단계: 월드에 세워 둔 차들(트렁크는 판 시드로)과 가득 찬 주유기. 걸어서 시작한다.
  return { seed, player: p, exp, horde, eq, quick: newQuickSlots(eq), torch: newTorch(), shelter, played: 0, zones: [], regions: [], districts: [], clock: DAY.start, sleepUntil: null, raids: new NightRaids(seed), indoors, vehicles, pumps: newPumps(), driving: null, wrecks: new Wrecks(world.solids, seed), supply, rescue: new Rescue() };
}

/**
 * 긴 일을 나눠 할 때 한 번 쉰다: 그사이 브라우저가 화면을 그리고 입력을 받는다. setTimeout은 겹쳐 부르면 4ms씩 늦고 가려진 탭에서는
 * 1초에 한 번만 돌아서 MessageChannel을 쓴다.
 */
function breathe(): Promise<void> {
  return new Promise(done => {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => { ch.port1.close(); done(); };
    ch.port2.postMessage(0);
  });
}

export default function DeadZoneApp({ onExit, launchIntent }: GameProps) {
  const world = useMemo(() => buildWorld(), []);
  const grid = useMemo(() => new SolidGrid(world.solids), [world]);
  const nav = useMemo(() => new NavGrid(world.solids, world.half), [world]);
  /** 캔버스는 장면을 만들 때마다 새로 붙인다(지울 때 WebGL 문맥을 버리므로 다시 쓰지 않는다). */
  const stage = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<DeadZoneScene | null>(null);
  /**
   * 13단계 품질(플랫폼 설정의 이 게임 extra.quality, 세이브와 따로). 성능 표시는 주소에 ?perf가 있을 때만(개발·측정용):
   * 0.5초마다 글자만 바꾼다(React를 다시 그리지 않는다).
   */
  const qualityChoice = useSettingsValue(st => parseQualityChoice(st.games[GAME_ID]?.extra?.quality));
  /** 글자 크기(플랫폼 설정의 이 게임 extra.text). 크기는 CSS가 data-text를 보고 정한다. */
  const textSize = useSettingsValue(st => parseTextSize(st.games[GAME_ID]?.extra?.text));
  const perfOn = useMemo(() => typeof location !== 'undefined' && new URLSearchParams(location.search).has('perf'), []);
  const perfBox = useRef<HTMLPreElement>(null);
  /** 일시정지 창에 보이는 지금 단계(auto가 고른 단계). 창을 열 때와 고를 때 장면에서 읽는다. */
  const [qualityLabel, setQualityLabel] = useState<string | null>(null);
  const pickQuality = useCallback((c: QualityChoice) => {
    settingsStore.setGame(GAME_ID, { extra: { quality: c } });
    const sc = sceneRef.current;
    if (sc) { sc.setQualityChoice(c); setQualityLabel(sc.quality.label); }
  }, []);
  /** 할 일 안내를 켰는가(플랫폼 설정의 이 게임 extra.guide). 프레임 고리는 ref로 읽는다. */
  /** 새 탐험의 난이도(38단계, 마지막에 고른 것). 진행 중인 판의 난이도는 level이다. */
  const newLevel = useSettingsValue(st => parseLevel(st.games[GAME_ID]?.extra?.level));
  const pickNewLevel = useCallback((v: Level) => settingsStore.setGame(GAME_ID, { extra: { level: v } }), []);
  const guideOn = useSettingsValue(st => parseGuide(st.games[GAME_ID]?.extra?.guide));
  const guideRef = useRef(guideOn);
  guideRef.current = guideOn;
  const pickGuide = useCallback((on: boolean) => settingsStore.setGame(GAME_ID, { extra: { guide: on ? 'on' : 'off' } }), []);
  /** 배경 소리의 크기(33단계, 이 게임 extra.ambience). 프레임 고리는 ref로 읽는다. */
  const ambience = useSettingsValue(st => parseAmbience(st.games[GAME_ID]?.extra?.ambience));
  const ambienceRef = useRef(ambience);
  ambienceRef.current = ambience;
  /** 화면 흔들림의 세기(35단계, extra.shake). 고른 적이 없으면 기기의 움직임 줄이기 설정을 따른다. */
  const shake = useSettingsValue(st => shakeLevel(st.games[GAME_ID]?.extra?.shake, prefersReducedMotion()));
  const shakeRef = useRef(shake);
  useEffect(() => { shakeRef.current = shake; if (sceneRef.current) sceneRef.current.shakeScale = SHAKE_GAIN[shake]; }, [shake]);
  const pickShake = useCallback((a: AmbienceLevel) => settingsStore.setGame(GAME_ID, { extra: { shake: a } }), []);
  const pickAmbience = useCallback((a: AmbienceLevel) => settingsStore.setGame(GAME_ID, { extra: { ambience: a } }), []);
  const pickTextSize = useCallback((text: TextSize) => settingsStore.setGame(GAME_ID, { extra: { text } }), []);
  // 다른 탭·설정에서 바뀐 값도 장면에 넣는다(같으면 그대로 둔다: auto가 내린 단계를 되돌리지 않게).
  useEffect(() => {
    const sc = sceneRef.current;
    if (sc && sc.quality.choice !== qualityChoice) sc.setQualityChoice(qualityChoice);
  }, [qualityChoice]);
  const player = useRef<Player>(newPlayer(world));
  /** 이번 탐험의 가방·뒤진 곳·밝힌 지도와 좀비 무리. 지도 그림(painter)은 화면이 생긴 뒤 만든다. */
  const [initialRun] = useState(() => {
    const horde = new Horde(world, grid, nav, 1);
    return {
    exp: new Expedition(ALL_LOOTABLES, 1, world.half), painter: null as MapPainter | null, horde,
    /** 건물 안(9단계): 건물마다의 실내 상태, 문에 하는 일(열쇠·사슬), 드나드는 연출. */
    indoors: new Indoors(world, horde, 1),
    doorWork: null as DoorWork | null,
    trans: null as Transition | null,
    /** 장비(무기·방어구)와 가방에서 고른 것을 쓰는 중인 것(4단계). */
    eq: newEquipment() as Equipment, using: null as Using | null,
    /** 판 시드(세이브에 적는다: 아직 열지 않은 상자의 내용물이 이어해도 같다). */
    seed: 1,
    /** 쉘터 구조물(6단계)과, 고치거나 다시 짓는 중인 것. */
    shelter: new Shelter(null),
    repair: null as { id: string; kind: 'repair' | 'rebuild'; t: number; total: number } | null,
    /** 밤 습격(7단계)과, 쉘터 침대에서 자는 중이면 그 잠. */
    raids: new NightRaids(1),
    sleep: null as Sleep | null,
    /** 퀵슬롯(8단계), 든 총의 한순간 상태(쏘는 간격·재장전), 무기를 꺼내 드는 진행(0~1, 1이면 다 꺼냈다). */
    quick: newQuickSlots() as QuickSlots,
    /** 손전등(15단계): 켜짐과 넣은 건전지에 남은 양. */
    torch: newTorch() as Torch,
    arm: newFirearm(),
    draw: 1,
    /** 11단계: 월드의 차들, 주유기, 타고 있는 차, 차에 하는 일. */
    vehicles: newVehicles(1) as Vehicle[],
    pumps: newPumps() as Pump[],
    driving: null as Vehicle | null,
    /** 19단계: 연료를 뺄 수 있는 버려진 차들. */
    wrecks: new Wrecks([], 1),
    /** 29단계: 보급품 투하. */
    supply: new SupplyDrops(1, []),
    /** 37단계: 구조 신호. */
    rescue: new Rescue(),
    carWork: null as CarWork | null,
    /** 17단계: 작업대에서 하는 일. */
    craftWork: null as CraftWork | null,
    };
  });
  const run = useRef(initialRun);
  /**
   * 건설 모드(6단계). 미리보기 자리와 판정은 매 프레임 장면 쪽에서 계산하고(바뀔 때만 다시 판정), 화면에는
   * buildUi로 올린다. place: 설치 버튼을 눌렀다(다음 프레임에 놓는다). armed: 철거를 한 번 눌러 둔 대상.
   */
  const build = useRef({ on: false, kind: 'fence' as BuildPick, rot: 0, place: false, key: '', t: 0, check: { ok: false, reason: '' } as PlaceCheck, at: null as { x: number; z: number } | null, target: null as string | null, armed: null as { id: string; t: number } | null });
  const [building, setBuilding] = useState(false);
  const [buildUi, setBuildUi] = useState<BuildUi>({ kind: 'fence', rot: 0, ok: false, reason: '', target: null });
  /** 열어 둔 창고(그 ID와 칸 사본). */
  const [storage, setStorage] = useState<{ id: string; items: Bag } | null>(null);
  /** 열어 둔 작업대의 ID(17단계). */
  const [bench, setBench] = useState<string | null>(null);
  /** 감시탑 위에 있는가와, 그 위에서 본 것. */
  const [watch, setWatch] = useState<Watch | null>(null);
  /** 지은 구조물 수(서 있는 것). 습격 안내와 메뉴에 쓴다. */
  const [standing, setStanding] = useState(0);
  /** 세이브 저장소(열리기 전에는 null). 저장 상태는 화면에 올린다. */
  const store = useRef<SaveStore | null>(null);
  const [saveInfo, setSaveInfo] = useState<SaveInfo>({ status: 'checking' });
  const [saveStatus, setSaveStatus] = useState<SaveStatus>({ state: 'idle', at: null });
  const [confirm, setConfirm] = useState<Confirm>(null);
  /** 처음 화면에 한 줄 알릴 것(저장을 지웠다, 읽지 못했다). */
  const [menuNote, setMenuNote] = useState('');
  /** 앞 저장에서 지난 게임 시간과, 그 뒤 무언가 바뀌었는지(뒤지기·먹기·장착…). 자동 저장이 본다. */
  const saveClock = useRef({ since: 0, dirty: false });
  const keys = useRef(new Set<string>());
  /** 마우스가 캔버스 위에 있을 때의 위치(px). 없으면 움직이는 방향을 본다. */
  const pointer = useRef<{ x: number; y: number } | null>(null);
  /** 가상 조이스틱 입력(−1~1)과 달리기 토글. */
  const stick = useRef({ x: 0, y: 0 });
  const touchRun = useRef(false);
  /** 조이스틱을 원 밖까지 밀어 달리는 중인가(34단계). 달리기 버튼(touchRun)과 따로 둔다. */
  const stickRun = useRef(false);
  /** 공격 버튼(왼쪽 클릭·Space·휴대폰 버튼)을 눌렀다. 다음 프레임에 휘두른다(총이면 쏜다). */
  const attackPress = useRef(false);
  /** 총의 받아 둔 누름: 남은 시간(초, 0이면 없음), 누를 때의 조준 방향, 누를 때 든 총(바꿔 든 총에서 나가지 않게). */
  const gunPress = useRef<{ left: number; aim: number | null; arm: Firearm | null }>({ left: 0, aim: null, arm: null });
  /**
   * 누른 공격을 모두 잊는다(이어질 휘두르기, 꺼내는 대로 나갈 공격까지). 나중에 한 일이 이긴다: 가방·멈춤·건설·던지기·치료·
   * 뒤지기·수리·문·차를 시작한 뒤에 앞서 누른 공격이 뒤늦게 나가 그 일을 끊지 않게.
   */
  function dropPress() {
    attackPress.current = false;
    gunPress.current.left = 0;
    if (player.current.swing) player.current.swing.queued = false;
  }
  /**
   * 8단계: 공격 버튼을 누르고 있다(소총은 누르고 있는 동안 이어 쏜다). 휴대폰에서 발사 버튼을 끌어 정한 조준 방향
   * (월드 각도)과, 손을 뗄 때 쏠 방향(한 번 쏘는 총은 손을 뗄 때 쏜다).
   */
  const triggerHeld = useRef(false);
  /** 조준(21단계): 마우스 오른쪽 단추를 누르는 동안(hold), 또는 V 키·휴대폰 조준 버튼으로 켜 둔 동안(on). */
  const sight = useRef({ hold: false, on: false });
  const [sightOn, setSightOn] = useState(false);
  /** 지금 들여다보는 조준경(화면의 스코프 테두리와 휴대폰 버튼). 조준하지 않으면 null. */
  const [sightUi, setSightUi] = useState<OpticId | 'iron' | null>(null);
  /** 스코프 테두리: 조준점을 따라가게 프레임마다 자리를 직접 바꾼다. */
  const scopeRing = useRef<HTMLDivElement>(null);
  /**
   * 던지기(39단계): 겨누는 것(null이면 아니다), 마지막에 고른 것, G로 돌아가며 고를 때 처음 것, 던진 뒤 지난 시간. 휴대폰은 공격 버튼을 끈 방향과 정도
   * (far 0~1)로 겨누고 손을 뗄 때 던진다(release). 'tap'은 끌지 않고 눌렀다.
   */
  const toss = useRef<{ item: ThrowId | null; last: ThrowId | null; first: ThrowId | null; since: number; aim: { dir: number; far: number } | null; release: { dir: number; far: number } | 'tap' | null }>({ item: null, last: null, first: null, since: 9, aim: null, release: null });
  const throws = useRef(new Throws());
  const [tossUi, setTossUi] = useState<ThrowId | null>(null);
  const touchAim = useRef<number | null>(null);
  const releaseAim = useRef<number | null>(null);
  /** 휴대폰 발사 버튼을 누를 때 든 무기. 누르는 사이 바꿨으면 뗄 때 쏘지 않는다(화면 값은 0.1초 늦으니 실제 장비로 본다). */
  const fireWeapon = useRef<string | null>(null);
  /** 이번 탐험에서 버틴 시간(초)과, 쓰러진 뒤 사망 화면까지 남은 시간, 게임 시계(7단계, 1일차 0시부터 센 게임 분). */
  const clock = useRef({ played: 0, death: -1, game: DAY.start as number });
  const mini = useRef<HTMLCanvasElement>(null);
  /** 나침반과, 시간이 걸리는 일의 둥근 진행 표시(28단계). 프레임마다 직접 바꾼다. */
  const compass = useRef<CompassHandle>(null);
  const bossBar = useRef<BossBarHandle>(null);
  const cast = useRef<CastHandle>(null);
  const [screen, setScreen] = useState<'menu' | 'play'>('menu');
  const [paused, setPaused] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [over, setOver] = useState<Over | null>(null);
  /** 구조 헬기를 탔다(37단계). 떠나는 모습을 보이는 동안의 시간은 gone(초)에 센다. */
  const [escape, setEscape] = useState<Escape | null>(null);
  /** 쓰러진 채 처음 화면으로 나갔다. 그대로 새로 시작하면 진 판으로 적고, 저장을 이어 하면 지운다. */
  const fallen = useRef(false);
  const gone = useRef(0), escapeRef = useRef(escape);
  escapeRef.current = escape;
  /** 판이 끝난 화면(쓰러졌거나 떠났다): 조작과 안내를 감춘다. */
  const ended = !!over || !!escape;
  // 가방 창은 게임을 멈추지 않는다(가방을 뒤지는 동안에도 좀비는 다가오고 시간이 흐른다). 다른 창은 멈춘다.
  const playing = screen === 'play' && !paused && (!panel || panel === 'bag') && !ended;
  const live = useRef(playing);
  live.current = playing;
  /** 가방 창이 열려 있는가(게임 루프와 키 입력이 읽는다: 이동은 되고 공격·조준은 안 된다). */
  const bagShown = useRef(false);
  bagShown.current = panel === 'bag';
  const onScreen = useRef(screen);
  onScreen.current = screen;
  const [renderError, setRenderError] = useState('');
  /**
   * 월드 그림을 짓는 진행(0~1, 1이면 다 지었다). 다 짓기 전에는 판에 들어가지 않는다: 허브의 "이어하기"로 왔으면 기다렸다가 들어간다(resumeWhenBuilt).
   */
  const [built, setBuilt] = useState(0);
  const resumeWhenBuilt = useRef<(() => void) | null>(null);
  const [hud, setHud] = useState<Hud>(() => hudOf(player.current, run.current.eq, zoneAt(world.spawn.x, world.spawn.z), run.current.torch, run.current.exp.bag, null));
  const [level, setLevel] = useState<Level>('normal');
  const [touchRunOn, setTouchRunOn] = useState(false);
  const [stickRunOn, setStickRunOn] = useState(false);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [bag, setBag] = useState<Bag>(() => [...run.current.exp.bag]);
  const [equipment, setEquipment] = useState<Equipment>(() => ({ ...run.current.eq }));
  /** 퀵슬롯(8단계): 칸의 화면 값, 눌린 칸(잠깐 번쩍), 든 총의 화면 값과 재장전 막대. */
  const [quickUi, setQuickUi] = useState<QuickUi[]>(() => quickUiOf(run.current.quick, run.current.exp.bag, run.current.eq, run.current.torch));
  const [quickFlash, setQuickFlash] = useState<{ i: number; key: number } | null>(null);
  const [gunUi, setGunUi] = useState<GunUi | null>(null);
  const reloadBar = useRef<HTMLSpanElement>(null);
  const [note, setNote] = useState<Note | null>(null);
  const [feed, setFeed] = useState<FeedLine[]>([]);
  const [searched, setSearched] = useState(0);
  const [kills, setKills] = useState(0);
  /** 처치 기록(28단계): 무엇으로 누구를 쓰러뜨렸는가. 잠깐 떴다 사라진다. */
  const [killFeed, setKillFeed] = useState<Kill[]>([]);
  const killId = useRef(0);
  /** 발밑과 손 가까이의 것(28단계): 가방 창의 주변 칸과 휴대폰의 줍기 목록. 그 둘이 보일 때만 0.1초마다 다시 본다. */
  const [near, setNear] = useState<NearRow[]>([]);
  /** 지도에 찍은 목적지(28단계). 나침반·미니맵·지도에 보인다. 저장하지 않는다. */
  const [mark, setMark] = useState<{ x: number; z: number } | null>(null);
  const markRef = useRef(mark);
  markRef.current = mark;
  /** Tab으로 연 가방은 Tab으로 닫는다. I로 연 가방에서는 Tab이 단추 사이를 옮긴다. */
  const tabBag = useRef(false);
  const bagRef = useRef<BagHandle>(null);
  /** 맞을 때마다 늘어 화면 가장자리의 붉은 번쩍임을 다시 튼다. */
  /** 맞은 것: 번쩍임을 다시 트는 번호와, 때린 쪽의 화면 가장자리(%). 방향이 없으면(떨어짐) null. */
  const [hurt, setHurt] = useState<{ key: number; side: { x: number; y: number } | null }>({ key: 0, side: null });
  /** 할 일 안내(26단계). goalShown은 끝냈다고 알릴 때 견줄 지난 할 일. */
  const [goal, setGoal] = useState<Goal | null>(null);
  const goalShown = useRef<Goal | null>(null);
  /** 게임 방법 창. */
  const [help, setHelp] = useState(false);
  /** 숨이 차서 휘두르지 못할 때마다 늘어 스태미나 막대를 흔든다. */
  const [tiredKey, setTiredKey] = useState(0);
  const feedId = useRef(0);
  /** 이번 탐험에서 들른 구역. 새 구역에 들 때마다 기록(최고치)으로 보낸다. */
  const visited = useRef(new Set<string>());
  const [visitedList, setVisitedList] = useState<string[]>([]);
  const records = useRecords();
  const recordsRef = useRef(records);
  // 판 기록(37단계): 떠나면 이긴 판, 쓰러진 뒤 새로 시작하면 진 판이다. 저장하고 나간 시간은 플레이 시간으로만 보고한다.
  const playClock = usePlayClock(playing), play = usePlayReport(playClock, records, true);
  recordsRef.current = records;
  /**
   * 가운데 위에 잠깐 뜨는 알림: 업적 달성, 새 지역(10단계, 위험도와 함께). 한 번에 하나만 띄우고, 겹쳐 오면 줄을 세워
   * 앞의 것이 사라진 뒤 띄운다(새 지역과 업적이 같은 자리에서 서로를 덮지 않게). 줄은 TOAST_QUEUE까지, 넘치면 오래된 것부터 버린다.
   */
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);
  const showToast = (label: string, text: string) => {
    const id = ++toastId.current;
    setToasts(q => q.some(t => t.label === label && t.text === text) ? q : [...q, { id, label, text }].slice(-TOAST_QUEUE));
  };
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;
  const toast = toasts[0] ?? null;
  /** 이번 탐험에서 들른 지역(10단계). 세이브에 적고 지도 목록에 표시한다. */
  const regionsSeen = useRef(new Set<RegionId>());
  /** 14단계: 들른 구역(처음 들어설 때만 알린다. 세이브에 적는다). */
  const districtsSeen = useRef(new Set<DistrictId>());
  const [regionList, setRegionList] = useState<RegionId[]>([]);
  /** 전체 지도 보기(10단계): 둘레·전체. */
  const [mapZoom, setMapZoom] = useState<MapZoom>('near');
  /** 시계 칩(7단계), 자는 중인 잠(덮개 화면), 가운데에 잠깐 뜨는 습격 알림. */
  const [sky, setSky] = useState<Sky>(() => skyOf(run.current.seed, DAY.start, run.current.raids, 0, run.current.rescue));
  const [sleeping, setSleeping] = useState<Sleep | null>(null);
  /**
   * 차(11단계): 휴대폰 운전 버튼 입력, 탔는가(화면을 운전용으로 바꾼다), 탄 동안의 계기판, 열어 둔 차량 메뉴(그 차·갈래·
   * 다시 그릴 번호), 경적을 마지막으로 울린 때(버틴 시간 기준), 시동 실패를 마지막으로 알린 때.
   */
  const driveTouch = useRef<DriveTouch>({ throttle: false, reverse: false, brake: false, left: false, right: false });
  const [drivingUi, setDrivingUi] = useState(false);
  const [carHud, setCarHud] = useState<CarHud | null>(null);
  const [carPanel, setCarPanel] = useState<{ id: string; tab: VehicleTab; rev: number } | null>(null);
  const hornAt = useRef(-99);
  /**
   * 8단계: 건설 모드로 바뀌거나 잠들면 휴대폰 발사 버튼이 사라진다. 누른 채 사라지면 손을 뗀 일(pointerup)이
   * 오지 않으니 여기서 방아쇠와 조준을 놓는다(소총이 혼자 계속 쏘지 않게).
   */
  useEffect(() => {
    triggerHeld.current = false;
    touchAim.current = null;
    releaseAim.current = null;
  }, [building, sleeping]);
  const [alert, setAlert] = useState<{ id: number; text: string; sub: string; tone: 'danger' | 'calm' } | null>(null);
  /** 화면 가장자리의 밤 어둠(세기는 프레임마다 직접 바꾼다)과 잠 진행 막대. */
  const nightVeil = useRef<HTMLDivElement>(null);
  /** 드나들 때 화면을 잠깐 덮는 어둠(9단계, 세기는 프레임마다 직접 바꾼다). */
  const fadeVeil = useRef<HTMLDivElement>(null);
  /** 건물 안에서 출구가 화면 밖이면 화면 가장자리에 그쪽을 가리키는 표시(프레임마다 자리를 직접 바꾼다). */
  const exitHint = useRef<HTMLDivElement>(null);
  /** 들어가 본 구역의 랜드마크가 화면 밖이면 가장자리에 방향·이름·거리(14단계, 많아야 둘). */
  const markHints = useRef<(HTMLDivElement | null)[]>([]);
  /** 랜드마크 표시가 덮으면 안 되는 상태판·오른쪽 칸의 화면 자리. 레이아웃을 매 장면 읽지 않게 0.5초마다 다시 잰다. */
  const markAvoid = useRef<{ at: number; boxes: ScreenBox[] }>({ at: -1, boxes: [] });
  const sleepBar = useRef<HTMLSpanElement>(null);
  /**
   * 터치 화면인가. 처음에는 기기의 주 입력으로 정하고, 그 뒤로는 실제로 쓴 입력을 따른다: 손가락으로 누르면 터치 HUD,
   * 마우스로 누르면 넓은 HUD(터치 노트북·마우스를 꽂은 태블릿). 프레임 고리는 ref로 읽어 바뀌어도 장면을 다시 짓지 않는다.
   */
  const [coarse, setCoarse] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches);
  const coarseRef = useRef(coarse);
  useEffect(() => { coarseRef.current = coarse; }, [coarse]);
  useEffect(() => {
    // 손을 뗀 뒤(그 누름의 click이 끝난 뒤)에 바꾼다: 누르는 도중에 바꾸면 누르던 단추가 사라져 눌림이 버려지거나 다른 단추에 떨어진다.
    let later = 0;
    const used = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' && e.pointerType !== 'mouse') return;
      const touch = e.pointerType === 'touch';
      window.clearTimeout(later);
      later = window.setTimeout(() => setCoarse(touch), 80);
    };
    window.addEventListener('pointerup', used, true);
    window.addEventListener('pointercancel', used, true);
    return () => { window.clearTimeout(later); window.removeEventListener('pointerup', used, true); window.removeEventListener('pointercancel', used, true); };
  }, []);

  // 조이스틱을 잡은 채 다른 손가락으로 누른 단추도 듣게 한다(34단계).
  useEffect(() => (coarse ? listenSecondTaps(document) : undefined), [coarse]);
  /** 넓은 화면의 HUD 배율(textSize.ts hudScale). 터치 화면은 화면이 작아 키우지 않는다. 크기는 CSS가 --dz-ui를 zoom으로 쓴다. */
  const [wideScale, setUiScale] = useState(() => (typeof window === 'undefined' ? 1 : hudScale(window.innerWidth, window.innerHeight)));
  const uiScale = coarse ? 1 : wideScale;
  useEffect(() => {
    const fit = () => setUiScale(hudScale(window.innerWidth, window.innerHeight));
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  useEffect(() => { setHudZoom(uiScale); return () => setHudZoom(1); }, [uiScale]);

  // 건설 모드에서는 Esc가 건설 모드를 닫는다(멈춤은 P로).
  // 일시정지는 열린 가방을 닫고 멈춘다(가방은 게임을 멈추지 않아 창을 떠나도 자동 일시정지가 걸린다. 두 대화창이 겹치지 않게).
  // 헬기가 떠나는 동안에는 멈추지 않는다(곧 뜰 결과 창과 겹치지 않게).
  const pause = useCallback(() => { if (escapeRef.current) return; setPanel(pn => (pn === 'bag' ? null : pn)); setQualityLabel(sceneRef.current?.quality.label ?? null); setPaused(true); }, []);
  useAutoPause({ active: playing, onPause: pause, keys: building ? ['KeyP'] : undefined });

  // 멈추거나 메뉴로 가면 눌려 있던 키를 놓는다(돌아왔을 때 혼자 걸어가지 않게).
  // 가방은 열어 둔 채 걷고 달릴 수 있다(21단계): 이동 키와 조이스틱은 그대로 두고, 방아쇠와 조준만 놓는다.
  const bagOpen = panel === 'bag';
  useEffect(() => {
    if (playing && !bagOpen) return;
    if (!playing) { keys.current.clear(); stick.current = { x: 0, y: 0 }; stickRun.current = false; setStickRunOn(false); }
    aimOff();
    dropPress();
    triggerHeld.current = false;
    touchAim.current = null;
    releaseAim.current = null;
    // 11단계: 휴대폰 운전 페달도 놓는다(멈춘 사이 손을 뗀 것이 단추에 닿지 않았을 수 있다).
    driveTouch.current = { throttle: false, reverse: false, brake: false, left: false, right: false };
  }, [playing, bagOpen]);

  // 입력 방식이 바뀌면 앞의 방식에서 눌려 있던 것을 놓는다: 사라진 터치 단추는 뗌을 알리지 못하고(달리기 켜 둠·조준·페달),
  // 멈춰 있던 마우스 커서는 터치 조준을 가로챈다.
  useEffect(() => {
    if (coarse) pointer.current = null;
    else { setTouchRun(false); stickRun.current = false; setStickRunOn(false); stick.current = { x: 0, y: 0 }; }
    dropPress();
    triggerHeld.current = false;
    touchAim.current = null;
    releaseAim.current = null;
    driveTouch.current = { throttle: false, reverse: false, brake: false, left: false, right: false };
  }, [coarse]);

  /** 조준을 푼다. keepHold면 켜 둔 것만 끈다(무기를 바꿈·부서짐·탑승·건설: 누르고 있는 오른쪽 단추는 그대로 이어진다). */
  function aimOff(keepHold = false) {
    sight.current.on = false;
    if (!keepHold) sight.current.hold = false;
    setSightOn(false);
  }
  /** 조준을 켜고 끈다(V 키·휴대폰 버튼). 총을 들었을 때만. */
  function toggleSight() {
    if (!live.current) return;
    const on = !sight.current.on && !!gunOf(run.current.eq);
    sight.current.on = on;
    setSightOn(on);
    // 조준하면 달릴 수 없으니 켜 둔 달리기를 끈다(34단계, 둘 다 켜진 채 달려지지 않는 일이 없게).
    if (on) { touchRun.current = false; setTouchRunOn(false); stickRun.current = false; setStickRunOn(false); }
  }
  /** 휴대폰의 달리기 버튼. 켜면 조준을 푼다. */
  function setTouchRun(on: boolean) {
    touchRun.current = on;
    setTouchRunOn(on);
    if (on && sight.current.on) { sight.current.on = false; setSightOn(false); }
  }
  /** 조이스틱을 원 밖까지 밀었다(안으로 들이거나 놓으면 false). 달리면 조준을 푼다. */
  const setStickRun = useCallback((on: boolean) => {
    stickRun.current = on;
    setStickRunOn(on);
    if (on && sight.current.on) { sight.current.on = false; setSightOn(false); }
  }, []);

  function pushFeed(text: string, tone: FeedLine['tone']) {
    const id = ++feedId.current;
    // 줄이 넘치면 오래된 것부터 뺀다. 짧은 화면은 3줄까지(10단계, 숨기기만 하면 앞의 줄이 사라진 뒤 숨은 옛 줄이 다시 떴다).
    const max = window.matchMedia?.(SHORT_SCREEN).matches ? FEED_MAX_SHORT : FEED_MAX;
    setFeed(f => [...f.slice(-(max - 1)), { id, text, tone }]);
  }
  /** 소식 줄 목록. 줄이 바뀌거나 화면 크기가 바뀌면 아래 조작에 닿는 만큼 오래된 줄을 뺀다(그리기 전에). */
  /** 20단계: 이 판에서 이미 알린 보급 주, 지나가는 무리를 알렸는가. 판이 바뀌면 처음으로 돌린다. */
  const cycleTold = useRef<{ week: number; round: number; herd: boolean; weather: WeatherKind | null }>({ week: 0, round: 0, herd: false, weather: null });
  const feedRef = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    const ol = feedRef.current;
    if (!ol || feed.length < 2) return;
    const drop = feedOverflow(ol);
    if (drop > 0) setFeed(list => list.slice(Math.min(drop, list.length - 1)));
    // 차에서 내리면 조이스틱이 다시 서고, 할 일 카드(26단계)가 뜨거나 길어지면 줄이 밀려 내려와 자리가 준다.
  }, [feed, drivingUi, sleeping, goal, guideOn]);
  useEffect(() => {
    const fit = () => {
      const ol = feedRef.current;
      const drop = ol ? feedOverflow(ol) : 0;
      if (drop > 0) setFeed(list => list.slice(Math.min(drop, list.length - 1)));
    };
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  const pushFeedRef = useRef(pushFeed);
  pushFeedRef.current = pushFeed;

  /** 지금 판의 세이브. 쓰러졌으면 null(쓰러진 판은 저장하지 않는다). */
  function snapshot(): SaveData | null {
    const r = run.current;
    return makeSave({
      seed: r.seed, player: player.current, bag: r.exp.bag, eq: r.eq, quick: r.quick, torch: r.torch, exp: r.exp, horde: r.horde, shelter: r.shelter, played: clock.current.played, zones: visited.current, regions: regionsSeen.current, districts: districtsSeen.current,
      clock: clock.current.game, sleepUntil: r.sleep?.until ?? null, raids: r.raids, indoors: r.indoors, vehicles: r.vehicles, pumps: r.pumps, driving: r.driving, wrecks: r.wrecks, supply: r.supply, rescue: r.rescue,
    });
  }
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;

  /**
   * 저장한다(게임 중에만 부른다). 내용은 실제로 쓰기 직전에 만든다. 쓰는 중이면 저장소가 요청을 모아
   * 끝난 뒤 한 번만 더 쓴다. manual(지금 저장)이면 성공도 알린다. 실패는 저장소 구독이 알린다.
   */
  function requestSave(manual = false) {
    const st = store.current;
    if (!st) return;
    saveClock.current = { since: 0, dirty: false };
    void st.save(() => snapshotRef.current()).then(ok => { if (manual && ok) pushFeedRef.current(L('저장했다', 'Saved'), 'info'); });
  }
  const requestSaveRef = useRef(requestSave);
  requestSaveRef.current = requestSave;
  /** 무언가 바뀌었다(뒤지기·먹기·장착·버리기·새 구역): 잠시 뒤 자동 저장한다. */
  const markDirty = () => { saveClock.current.dirty = true; };

  // 저장소를 열고 세이브를 확인한다. 허브에서 "이어하기"로 들어왔으면 확인되는 대로 바로 이어 간다.
  useEffect(() => {
    let cancelled = false, off = () => {};
    void openSaveStore().then(async st => {
      if (cancelled) return;
      store.current = st;
      let failing = false;
      off = st.subscribe(s => {
        setSaveStatus(s);
        // 실패는 연달아 나도 한 번만 알린다(한 번 성공하면 다시 알린다).
        if (s.state === 'failed' && !failing) pushFeedRef.current(L(`저장하지 못했다 · ${s.error ?? '저장 공간을 확인해 주세요'}`, `Save failed · ${s.error ?? 'Check your storage space'}`), 'danger');
        if (s.state !== 'saving') failing = s.state === 'failed';
      });
      const r = await st.load();
      if (cancelled) return;
      setSaveInfo({ ...r, persistent: st.persistent });
      setSaveStatus(st.status);
      if (launchIntent === 'resume' && r.status === 'ok') {
        const go = () => continueRef.current(r.data, r);
        if (sceneRef.current) go(); else resumeWhenBuilt.current = go;
      }
    });
    return () => { cancelled = true; off(); };
  }, [launchIntent]);

  // 페이지를 닫거나 새로고침하거나 다른 앱으로 갈 때: 비상 사본을 곧바로(동기로) 적고 본 저장도 시작한다.
  // 비동기 저장이 끝나기 전에 페이지가 사라져도 비상 사본이 남고, 다음에 열면 더 새것을 고른다.
  useEffect(() => {
    const flush = () => {
      const st = store.current;
      if (!st || onScreen.current !== 'play') return;
      const data = snapshotRef.current();
      if (!data) return;
      st.emergency(data);
      void st.save(() => snapshotRef.current());
    };
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
      // 게임이 화면에서 내려갈 때(브라우저 뒤로 가기로 허브에 가는 등)도 같은 방법으로 남긴다.
      flush();
    };
  }, []);

  // 멈추면 저장한다(일시정지 창을 열 때, 탭을 떠나 저절로 멈출 때).
  useEffect(() => { if (paused) requestSaveRef.current(); }, [paused]);

  /**
   * 손 닿는 구조물(6단계)과 할 일. 뒤질 곳이 더 가까우면 null(뒤지기가 먼저). 가득 찬 벽은 할 일이 없어 고르지
   * 않는다. 창고·감시탑은 F로 열거나 오르고, 상했으면 R로 고친다. 부서진 것은 무엇이든 다시 짓는다.
   * 깡통 줄(17단계)은 밟고 설 수 있어 늘 가장 가까우므로, 다른 구조물에 할 일이 없을 때만 고른다.
   */
  function structureTarget(p: Player): { s: Structure; action: 'repair' | 'rebuild' | 'open' | 'climb' | 'craft' | FacilityAction; alt: 'repair' | 'refuel' | null } | null {
    const { shelter } = run.current, line = (s: Structure) => !!STRUCTURES[s.kind].trip;
    return actionOn(shelter.target(p.x, p.z, undefined, s => !line(s) && !idle(s) && !STRUCTURES[s.kind].open), p) ?? actionOn(shelter.target(p.x, p.z, undefined, line), p);
  }
  /** 아직 기다려야 하는 멀쩡한 시설(18단계). 할 일이 없으므로 옆의 차·문·물건을 가로채지 않게 맨 나중에만 고른다. */
  function idle(s: Structure) {
    return s.hp >= STRUCTURES[s.kind].maxHp && !!s.fac && isFacility(s.kind) && facilityAction(s.kind, s.fac, run.current.shelter.now) === 'wait';
  }
  function idleTarget(p: Player): ReturnType<typeof structureTarget> {
    const { shelter, exp } = run.current, s = exp.target(p.x, p.z) ? null : shelter.target(p.x, p.z, undefined, idle);
    return s && { s, action: 'wait', alt: null };
  }
  const idleTargetRef = useRef(idleTarget);
  idleTargetRef.current = idleTarget;
  function actionOn(s: Structure | null, p: Player): ReturnType<typeof structureTarget> {
    if (!s) return null;
    const { exp } = run.current;
    const lt = exp.target(p.x, p.z);
    if (lt) {
      const { w, d } = footprint(s.kind, s.rot);
      const sd = Math.hypot(Math.max(Math.abs(p.x - s.x) - w / 2, 0), Math.max(Math.abs(p.z - s.z) - d / 2, 0));
      if (lt.dist <= sd) return null;
    }
    const plan = repairPlan(s);
    if (plan.kind === 'rebuild') return { s, action: 'rebuild', alt: null };
    const alt = plan.kind === 'repair' ? 'repair' : null;
    if (s.kind === 'storage') return { s, action: 'open', alt };
    if (s.kind === 'watchtower') return { s, action: 'climb', alt };
    if (STRUCTURES[s.kind].bench) return { s, action: 'craft', alt };
    // 18단계: 시설은 F로 그때 할 일 하나, R로 수리(다 멀쩡하면 발전기에 한 통 더 붓기).
    if (s.fac && isFacility(s.kind)) {
      const action = facilityAction(s.kind, s.fac, run.current.shelter.now);
      // 기다리는 동안 상했으면 F가 바로 수리다(다른 구조물과 같다).
      if (action === 'wait') return alt ? { s, action: 'repair', alt: null } : null;
      return { s, action, alt: alt ?? (action !== 'refuel' && run.current.shelter.canRefuel(s, exp.bag) ? 'refuel' : null) };
    }
    return alt ? { s, action: 'repair', alt: null } : null;
  }
  const structureTargetRef = useRef(structureTarget);
  structureTargetRef.current = structureTarget;

  /** 고치기·다시 짓기를 시작한다(재료가 모자라면 시작하지 않고 알린다). 움직이거나 맞으면 그만둔다. */
  function startRepair(s: Structure) {
    const r = run.current, plan = repairPlan(s);
    if (plan.kind === 'full') return;
    const lack = missingItems(r.exp.bag, plan.cost);
    if (lack.length) { pushFeed(L(`${STRUCTURES[s.kind].name}: 재료가 모자란다 · ${costText(lack)}`, `${STRUCTURES[s.kind].name}: Not enough materials · ${costText(lack)}`), 'warn'); sound.play('deny'); return; }
    r.exp.cancel();
    // 몹시 피곤하면 손이 느리다(7단계).
    r.repair = { id: s.id, kind: plan.kind, t: 0, total: plan.time * workMul(player.current) };
  }

  /** 시설을 쓴다(18단계). refuel이면 켜 둔 발전기에 한 통 더 붓는다. 기다릴 일이면 얼마나 남았는지 알린다. */
  function operateFacility(s: Structure, refuel = false) {
    const r = run.current, name = STRUCTURES[s.kind].name;
    if (!s.fac || !isFacility(s.kind)) return;
    if (!refuel && facilityAction(s.kind, s.fac, r.shelter.now) === 'wait') { pushFeed(`${name}: ${facilityNote(s, r.shelter)}`, 'info'); return; }
    r.exp.cancel();
    const res = refuel ? r.shelter.refuel(s.id, r.exp.bag) : r.shelter.operate(s.id, r.exp.bag);
    if (!res.ok) { pushFeed(`${name}: ${res.reason}`, 'warn'); sound.play('deny'); return; }
    const got = res.got ? stackText(res.got) : '';
    const text: Partial<Record<FacilityAction, string>> = {
      collect: L(`${got} 받았다${res.left ? ` · 가방이 차서 ${res.left}병은 통에 남겼다` : ''}`, `Collected ${got}${res.left ? ` · Bag is full, left ${res.left} in the barrel` : ''}`), filter: L('필터를 새 천으로 갈았다', 'Changed the filter with fresh cloth'), plant: L('씨앗을 심었다 · 사흘 뒤에 거둔다', 'Planted seeds · Harvest in three days'),
      harvest: L(`${got} 거두었다 · 씨를 받아 다시 심었다`, `Harvested ${got} · Saved seeds and replanted`), powerOn: L('발전기를 켰다 · 도는 소리가 멀리 들린다', 'Generator on · The noise carries far'), powerOff: L('발전기를 껐다', 'Generator off'), refuel: L('연료 10L를 부었다 · 빈 연료통이 남았다', 'Poured 10L of fuel · Empty fuel can left'),
      load: L(`${got} 넣었다${r.shelter.power() ? '' : ' · 발전기를 켜야 쏜다'}`, `Loaded ${got}${r.shelter.power() ? '' : ' · Fires only with the generator on'}`),
    };
    const noise: Partial<Record<FacilityAction, DeadZoneSound>> = { collect: 'pour', harvest: 'pickup', powerOn: 'engineCatch', powerOff: 'stall', refuel: 'pour', load: 'reloadEnd' };
    sound.play(noise[res.action] ?? 'use');
    pushFeed(text[res.action] ?? name, 'item');
    setBag([...r.exp.bag]);
    markDirty();
  }

  /** 쉘터 단계가 이번 탐험에서 처음 오르면 알린다(18단계). 무너졌다 다시 세운 것은 알리지 않는다. */
  const stageSeen = useRef(0);
  function noteStage() {
    const { shelter } = run.current, n = shelter.stage();
    if (n <= stageSeen.current) return;
    stageSeen.current = n;
    pushFeed(L(`쉘터 ${n}단계 · ${SHELTER_STAGES[n].name} · 이제 ${shelter.cap()}개까지 지을 수 있다`, `Shelter stage ${n} · ${SHELTER_STAGES[n].name} · Can now build up to ${shelter.cap()}`), 'info');
  }
  const noteStageRef = useRef(noteStage);
  noteStageRef.current = noteStage;

  /** 감시탑에 오른다(6단계): 탑 한가운데 발판 위에 서고, 카메라가 물러서며 미니맵에 둘레의 좀비가 보인다. */
  function climb(s: Structure) {
    const p = player.current;
    run.current.exp.cancel();
    p.perch = STRUCTURES.watchtower.perch ?? 3;
    p.x = s.x; p.z = s.z; p.vx = p.vz = 0;
    sceneRef.current?.setZoom(BUILD.watchZoom);
    setWatch({ count: 0, nearest: null, raiders: 0 });
    pushFeed(L('감시탑에 올랐다 · 둘레의 좀비가 지도에 붉게 보인다', 'Climbed the watchtower · Nearby zombies show red on the map'), 'info');
  }

  /** 감시탑에서 내려온다(사다리 발치로). fell이면 탑이 무너져 떨어졌다. */
  function descend(fell = false) {
    const p = player.current;
    if (!p.perch) return;
    const tower = run.current.shelter.target(p.x, p.z, 0.5);
    const foot = tower && tower.kind === 'watchtower' ? ladderFoot(tower) : { x: p.x, z: p.z + 1.6 };
    p.perch = 0;
    p.x = foot.x; p.z = foot.z;
    resolveSolids(p, PLAYER.radius, grid, world.half, run.current.shelter.playerGrid);
    sceneRef.current?.setZoom(1);
    setWatch(null);
    if (fell) {
      p.health = Math.max(1, p.health - 10);
      pushFeed(L('감시탑이 무너져 떨어졌다 · 체력 −10', 'The watchtower collapsed and you fell · Health −10'), 'danger');
      setHurt(h => ({ key: h.key + 1, side: null }));
    }
  }
  const descendRef = useRef(descend);
  descendRef.current = descend;

  /** 지금 잠들 수 없는 까닭(7단계). 잘 수 있으면 null. */
  function sleepBlock(p: Player): string | null {
    const { raids, horde } = run.current, inside = run.current.indoors.active;
    if (raids.pressing) return L('습격이 다가온다 · 지금은 잘 수 없다', 'A raid is coming · Cannot sleep now');
    // 쉘터 안(24단계): 바깥에 어슬렁거리는 것은 문이 막아 준다. 안에 들어온 놈이 있거나 뚫린 곳이 있으면 못 잔다.
    if (inside) {
      if (inside.horde.alive().length) return L('집 안에 좀비가 있다 · 먼저 쓰러뜨리자', 'Zombies in the house · Take them down first');
      if (inside.breached) return L('문이나 창이 뚫려 있다 · 먼저 막자', 'A door or window is breached · Block it first');
      return p.fatigue < SLEEP.minFatigue ? L(`아직 졸리지 않다 · 피로 ${Math.ceil(p.fatigue)}`, `Not sleepy yet · Fatigue ${Math.ceil(p.fatigue)}`) : null;
    }
    if (horde.alive().some(z => Math.hypot(z.x - p.x, z.z - p.z) < SLEEP.wakeDist)) return L('가까이 좀비가 있다 · 먼저 쫓아내자', 'Zombies nearby · Drive them off first');
    if (p.fatigue < SLEEP.minFatigue) return L(`아직 졸리지 않다 · 피로 ${Math.ceil(p.fatigue)}`, `Not sleepy yet · Fatigue ${Math.ceil(p.fatigue)}`);
    // 잠드는 자리(침대 옆)가 구조물에 막혔다: 침대 둘레는 짓지 못하지만 6단계 세이브에는 이미 있을 수 있다.
    const blockers = run.current.shelter.playerGrid;
    if (blockers && overlapsAt(BEDSIDE.x, BEDSIDE.z, PLAYER.radius, blockers)) return L('침대 옆이 구조물에 막혀 있다 · 먼저 치우자', 'The bedside is blocked by a structure · Clear it first');
    return null;
  }

  /**
   * 차에서 쪽잠(19단계: Z, 휴대폰은 쪽잠 버튼): 차를 세우고 문을 잠근 채 두 시간만 잔다. 피로는 침대의 절반만 풀린다.
   * 창이 깨진 차는 창 철망을 달아야 잔다. 좀비가 차를 두드리면 깬다.
   */
  function nap() {
    const p = player.current, r = run.current, v = r.driving;
    if (!v || !live.current || p.dead || p.asleep) return;
    const near = r.horde.alive().some(z => Math.hypot(z.x - p.x, z.z - p.z) < SLEEP.wakeDist);
    const why = Math.abs(v.speed) > VEHICLE.exitSpeed ? L('차를 세워야 잘 수 있다', 'Stop the car to sleep')
      : r.raids.pressing ? L('습격이 다가온다 · 지금은 잘 수 없다', 'A raid is coming · Cannot sleep now')
      : near ? L('가까이 좀비가 있다 · 먼저 따돌리자', 'Zombies nearby · Lose them first')
      : wrecked(v) || (v.glass && !v.mods.includes('mesh')) ? L('창이 깨져 문을 잠가도 소용없다 · 차체를 고치거나 창 철망을 달자', 'Windows are broken, locking the doors is no use · Repair the body or fit window mesh')
      : p.fatigue < SLEEP.nap.minFatigue ? L(`차에서 잘 만큼 졸리지 않다 · 피로 ${Math.ceil(p.fatigue)} (${SLEEP.nap.minFatigue}부터)`, `Not sleepy enough to sleep in the car · Fatigue ${Math.ceil(p.fatigue)} (from ${SLEEP.nap.minFatigue})`) : null;
    if (why) { pushFeed(why, 'warn'); sound.play('deny'); return; }
    if (v.engine !== 'off') stopEngine(v);
    v.speed = 0; v.steer = 0; v.braking = false;
    keys.current.clear();
    driveTouch.current = { throttle: false, reverse: false, brake: false, left: false, right: false };
    p.asleep = true;
    const sl: Sleep = { from: clock.current.game, until: clock.current.game + SLEEP.nap.hours * 60, before: { fatigue: p.fatigue, hunger: p.hunger, thirst: p.thirst } };
    r.sleep = sl;
    setSleeping(sl);
    sound.play('doorClose');
    markDirty();
  }
  const napRef = useRef(nap);
  napRef.current = nap;

  /** 침대에서 F: 잘 수 있으면 잠의 길이를 고르는 창을 연다(그동안 게임은 멈춘다). */
  function askSleep() {
    const p = player.current, why = sleepBlock(p);
    if (why) { pushFeed(why, 'warn'); sound.play('deny'); return; }
    run.current.exp.cancel();
    setPanel('sleep');
  }

  /** 잠든다(7단계): 침대 옆에 서고(그림은 침대 위에 눕는다), 하던 일을 놓고, 덮개 화면을 띄운다. */
  function startSleep(until: number) {
    const p = player.current, r = run.current;
    setPanel(null);
    const why = sleepBlock(p);
    if (why) { pushFeed(why, 'warn'); return; }
    r.exp.cancel(); r.repair = null; r.using = null;
    if (build.current.on) toggleBuild(false);
    const it = r.indoors.active, side = it?.def.home?.bed.side;
    if (it && side) { p.x = it.def.ox + side.x; p.z = it.def.oz + side.z; p.facing = Math.PI / 2; }
    else { p.x = BEDSIDE.x; p.z = BEDSIDE.z; p.facing = -Math.PI / 2; }
    p.vx = p.vz = 0;
    p.asleep = true;
    const sl: Sleep = { from: clock.current.game, until, before: { fatigue: p.fatigue, hunger: p.hunger, thirst: p.thirst } };
    r.sleep = sl;
    setSleeping(sl);
    sound.play('use');
    markDirty();
  }

  /** 깬다(7단계). 숨은 다 고른 채로 일어난다. 까닭에 따라 알리고, 얼마나 나아졌는지 보인다. */
  function wake(reason: WakeReason) {
    const p = player.current, r = run.current, sl = r.sleep;
    if (!p.asleep || !sl) return;
    p.asleep = false;
    r.sleep = null;
    setSleeping(null);
    if (!p.dead) restStamina(p);
    // 차 안이면 그대로 앉아 있다(19단계).
    const it = r.indoors.active;
    if (it) resolveSolids(p, PLAYER.radius, it.grid, it.world.half, it.playerGrid);
    else if (!r.driving) resolveSolids(p, PLAYER.radius, grid, world.half, r.shelter.playerGrid);
    const slept = Math.max(0, clock.current.game - sl.from), b = sl.before;
    const change = L(`${Math.floor(slept / 60)}시간 ${Math.round(slept % 60)}분 잠 · 피로 ${Math.round(p.fatigue - b.fatigue)} · 허기 ${Math.round(p.hunger - b.hunger)} · 갈증 ${Math.round(p.thirst - b.thirst)}`, `Slept ${Math.floor(slept / 60)}h ${Math.round(slept % 60)}m · Fatigue ${Math.round(p.fatigue - b.fatigue)} · Hunger ${Math.round(p.hunger - b.hunger)} · Thirst ${Math.round(p.thirst - b.thirst)}`);
    const lead = reason === 'rested' ? L(`잘 잤다 · ${clockText(clock.current.game)}`, `Slept well · ${clockText(clock.current.game)}`) : reason === 'raid' ? L('습격 경고에 잠에서 깼다', 'Woke to the raid warning')
      : reason === 'hit' ? L('공격받아 잠에서 깼다', 'Woke up under attack') : reason === 'near' ? L('인기척에 잠에서 깼다', 'Woke to something nearby') : reason === 'cans' ? L('깡통 소리에 잠에서 깼다', 'Woke to the cans rattling') : reason === 'knock' ? L('차를 두드리는 소리에 잠에서 깼다', 'Woke to banging on the car') : reason === 'door' ? L('집을 두드리는 소리에 잠에서 깼다', 'Woke to banging on the house') : L('일어났다', 'Got up');
    pushFeed(lead, reason === 'rested' || reason === 'user' ? 'info' : 'danger');
    pushFeed(change, 'item');
    markDirty();
  }
  const wakeRef = useRef(wake);
  wakeRef.current = wake;

  /**
   * F(휴대폰은 손 버튼): 손 닿는 곳을 뒤지거나 읽거나 줍는다. 잠겨 있으면 무엇이 필요한지 알린다.
   * 6단계: 구조물이 더 가까우면 그것을 고치거나·다시 짓거나·열거나(창고)·오른다(감시탑). 탑 위에서는 내려온다.
   */
  function interact() {
    if (!live.current) return;
    const p = player.current;
    // 자는 중이면 F는 일어나기다(7단계).
    if (p.asleep) { wake('user'); return; }
    // 11단계: 차에 탔으면 F는 내리기다.
    if (run.current.driving) { if (!p.dead) leaveCar(); return; }
    // 31단계: 무엇을 쓰는 중이면 F는 그만두기다.
    if (run.current.using) { stopUse(); return; }
    if (p.dead || p.swing || run.current.repair || run.current.doorWork || run.current.trans || run.current.carWork || run.current.craftWork) return;
    dropPress();
    if (p.perch) { descend(); return; }
    const inside = !!run.current.indoors.active;
    // 침대에 손이 닿으면 잠(7단계). 침대 둘레에는 구조물을 짓지 못하므로 다른 것과 겹치지 않는다.
    if (atBed(p, run.current.indoors.active) && !run.current.exp.offer(p.x, p.z)) { askSleep(); return; }
    // 37단계: 무전기와 헬기.
    const rt = rescueTarget(p);
    if (rt === 'heli') { boardHeli(); return; }
    if (rt === 'radio') { callRescue(); return; }
    // 24단계: 쉘터 안에서 상한 창에 손이 닿으면 고친다(현관문은 F가 나가기라 R로 고친다).
    const gap = windowTarget(p);
    if (gap) { startMend(gap); return; }
    const st = inside ? null : structureTarget(p);
    if (st) {
      if (st.action === 'open') { run.current.exp.cancel(); setStorage({ id: st.s.id, items: [...(st.s.items ?? [])] }); setPanel('storage'); }
      else if (st.action === 'climb') climb(st.s);
      else if (st.action === 'craft') { run.current.exp.cancel(); syncEquipment(); setBench(st.s.id); setPanel('craft'); }
      else if (st.action === 'repair' || st.action === 'rebuild') startRepair(st.s);
      else operateFacility(st.s);
      return;
    }
    // 9단계: 문(뒤질 곳보다 가까우면).
    const dt = doorTarget(p);
    if (dt) { doorAct(dt); return; }
    // 11단계: 차(타기·열기), 주유기(빈 통 채우기).
    const car = inside ? null : carTarget(p);
    if (car) { carAct(car.v); return; }
    const pump = inside || run.current.exp.offer(p.x, p.z) ? null : pumpNear(run.current.pumps, p.x, p.z, PUMP_REACH);
    if (pump) { startFill(pump, Infinity); return; }
    const wreck = inside ? null : wreckTarget(p);
    if (wreck) { startSiphon(wreck); return; }
    const waiting = inside ? null : idleTarget(p);
    if (waiting) { operateFacility(waiting.s); return; }
    const r = run.current.exp.begin(p.x, p.z, workMul(p));
    if (r?.result === 'locked') {
      const key = r.target.loot.locked;
      pushFeed(L(`${r.target.loot.name}: 잠겨 있다${key ? ` · ${ITEMS[key].name}${subjectParticle(ITEMS[key].name)} 필요하다` : ''}`, `${r.target.loot.name}: Locked${key ? ` · Needs ${ITEMS[key].name}` : ''}`), 'warn');
    }
  }
  /** 손이 닿는 무전기나 헬기(37단계). 무전기는 발밑의 것을 줍는 데 양보하고, 헬기는 무엇보다 먼저다. */
  function rescueTarget(p: Player): 'radio' | 'heli' | null {
    const r = run.current, t = r.indoors.active || p.perch ? null : r.rescue.target(p.x, p.z);
    return t === 'radio' && r.exp.offer(p.x, p.z) ? null : t;
  }
  const rescueTargetRef = useRef(rescueTarget);
  rescueTargetRef.current = rescueTarget;

  /** 무전기로 구조를 부른다. 우두머리가 남았거나 재료가 모자라면 까닭을 알린다. */
  function callRescue() {
    const { rescue, horde, exp } = run.current, no = rescue.blocked(horde.bossesDown, exp.bag);
    if (no) {
      sound.play('deny');
      pushFeed('bosses' in no ? L(`무전기 · 우두머리가 남은 땅에는 헬기를 보낼 수 없다고 한다. 남은 것: ${bossNames(no.bosses)}`, `Radio · They cannot send a helicopter while bosses remain. Left: ${bossNames(no.bosses)}`) : L(`무전기: 재료가 모자란다 · ${costText(no.lack)}`, `Radio: Not enough materials · ${costText(no.lack)}`), 'warn');
      return;
    }
    const spent = costText(rescue.cost);
    rescue.call(horde.bossesDown, exp.bag);
    exp.cancel();
    setBag([...exp.bag]);
    sound.play('radio');
    haptic([20, 30, 20]);
    setAlert({ id: Date.now(), text: L('구조 신호를 보냈다', 'Rescue signal sent'), sub: L('헬기가 올 때까지 3분 · 통신탑에서 멀어지지 말자', 'Helicopter in 3 minutes · Stay near the radio tower'), tone: 'danger' });
    pushFeed(L(`신호가 잡혔다${spent ? ` · ${spent} 씀` : ''} · 소리를 듣고 무리가 온다`, `Signal picked up${spent ? ` · Used ${spent}` : ''} · A horde heard it and is coming`), 'warn');
    requestSave();
  }

  /** 헬기에 탄다: 이 게임의 이기는 끝. 결과는 헬기가 떠난 뒤에 띄운다. 남아서 이어 살 수 있게 그대로 저장한다. */
  function boardHeli() {
    const { rescue, horde, exp } = run.current, rec = recordsRef.current;
    if (!rescue.board()) return;
    gone.current = 0;
    exp.cancel();
    sound.play('doorClose');
    setAlert(null);
    // 가방을 연 채로 탔으면 닫는다(결과 창과 겹치지 않게).
    setPanel(null);
    reportEnd('win');
    setEscape({ level: player.current.level, seconds: clock.current.played, kills: horde.kills, searched: exp.searched(), day: dayOf(clock.current.game), regions: regionsSeen.current.size, times: rec.record()?.wins ?? 1, shown: false });
    requestSave();
  }

  /** 판이 끝났다고 플랫폼에 알린다(37단계). */
  function reportEnd(outcome: 'win' | 'lose') {
    const { horde, exp } = run.current;
    const { unlocked } = recordsRef.current.reportRun({ outcome, difficulty: player.current.level, durationMs: playClock.elapsed(), reportedMs: play.reportedMs(), stats: { days: dayOf(clock.current.game), kills: horde.kills, searched: exp.searched(), bosses: horde.bossesDown.size } });
    play.markReported();
    if (unlocked.length) showToastRef.current(L('업적 달성', 'Achievement unlocked'), unlocked.map(u => u.title).join(' · '));
  }

  /** 떠난 뒤에도 남아 산다: 헬기는 갔고, 판은 이어진다. */
  function stayBehind() {
    player.current.invuln = Math.max(player.current.invuln, 3);
    setEscape(null);
    pushFeed(L('헬기를 보내고 이 땅에 남았다', 'Sent the helicopter away and stayed'), 'info');
  }

  // 헬기가 떠나는 모습을 보이고 나서 결과를 띄운다.
  useEffect(() => {
    if (!escape || escape.shown) return;
    const id = window.setTimeout(() => setEscape(e => e && { ...e, shown: true }), prefersReducedMotion() ? ESCAPE_VIEW_SHORT : ESCAPE_VIEW);
    return () => window.clearTimeout(id);
  }, [escape]);

  const interactRef = useRef(interact);
  interactRef.current = interact;
  /** F(손 버튼)를 뗐다: 상자를 열던 중이면 그만둔다(27단계, 꾹 눌러야 열린다). */
  function releaseInteract() {
    const { exp } = run.current;
    if (exp.search && isHold(exp.search.action)) exp.cancel();
  }
  const releaseRef = useRef(releaseInteract);
  releaseRef.current = releaseInteract;

  /**
   * 손 닿는 문(9단계): 건물 안이면 실내 문(출입문은 나가기), 밖이면 들어갈 수 있는 건물의 출입문(잠겼으면 열쇠·사슬).
   * 뒤질 곳이 더 가까우면 null(뒤지기가 먼저).
   */
  function doorTarget(p: Player): DoorTarget | null {
    const r = run.current, it = r.indoors.active, lt = r.exp.target(p.x, p.z);
    if (it) {
      const t = it.doorTarget(p.x, p.z, r.exp.bag);
      if (!t || (lt && lt.dist < t.dist)) return null;
      return { it, door: t.door, action: t.action, outside: false };
    }
    const ext = exteriorDoorAt(p.x, p.z, INDOOR.reach);
    if (!ext || (lt && lt.dist < ext.dist)) return null;
    const ins = r.indoors.get(ext.building.id), d = ins.entrance;
    const action: DoorAction = d.state === 'locked' ? (ins.actionFor(d, r.exp.bag, false) ?? 'locked') : 'enter';
    return { it: ins, door: d, action, outside: true };
  }
  const doorTargetRef = useRef(doorTarget);
  doorTargetRef.current = doorTarget;

  /** 문 자리(세상 좌표): 바깥 출입문은 바깥 벽 앞, 실내 문은 그 문 가운데. */
  function doorSpot(it: Interior, d: DoorRuntime, outside: boolean) {
    return outside ? { x: it.def.door.x, z: it.def.door.z } : { x: it.def.ox + d.def.x, z: it.def.oz + d.def.z };
  }

  /** 문에 할 일을 한다(9단계). 열고 닫기는 바로, 열쇠·사슬은 시간이 걸린다(움직이면 그만둔다). */
  function doorAct(t: DoorTarget) {
    const r = run.current, p = player.current, d = t.door, name = d.def.name;
    switch (t.action) {
      case 'enter': beginTransition(t.it, true); return;
      case 'exit': beginTransition(t.it, false); return;
      case 'open': case 'close': {
        const bodies = [{ x: p.x, z: p.z, r: PLAYER.radius }, ...t.it.horde.alive().map(z => ({ x: z.x, z: z.z, r: ZOMBIE_TYPES[z.kind].radius }))];
        const res = t.it.toggle(d.def.id, bodies);
        if (!res.ok) { if (res.reason) pushFeed(`${name}: ${res.reason}`, 'warn'); sound.play('deny'); return; }
        sound.play(res.state === 'open' ? 'doorOpen' : 'doorClose');
        const at = doorSpot(t.it, d, false);
        t.it.horde.noise.emit('step', at.x, at.z, 1.3);
        markDirty();
        return;
      }
      case 'locked': {
        sound.play('doorLocked');
        const key = d.def.key;
        pushFeed(L(`${name}: 잠겨 있다${key ? ` · ${ITEMS[key].name}${subjectParticle(ITEMS[key].name)} 필요하다` : ''}`, `${name}: Locked${key ? ` · Needs ${ITEMS[key].name}` : ''}`), 'warn');
        return;
      }
      case 'barred': sound.play('doorLocked'); pushFeed(L(`${name}: 바깥에서 단단히 막혀 열리지 않는다`, `${name}: Barred tight from outside`), 'warn'); return;
      case 'unlock': case 'force': {
        if (t.action === 'force' && (!r.eq.weapon || gunOf(r.eq))) { pushFeed(L(`${name}: 사슬을 끊으려면 근접 무기를 들어야 한다`, `${name}: Hold a melee weapon to break the chain`), 'warn'); sound.play('deny'); return; }
        r.exp.cancel(); r.repair = null; r.using = null;
        r.doorWork = { building: t.it.def.id, door: d.def.id, kind: t.action, t: 0, total: (t.action === 'force' ? INDOOR.forceTime : INDOOR.unlockTime) * workMul(p), noiseT: 0, outside: t.outside };
        if (t.action === 'unlock') sound.play('unlock');
        return;
      }
    }
  }

  /** 쉘터 안에서 손이 닿는 상한 창(24단계). 떨어진 것이 더 가까우면 null(줍기가 먼저, 문·차와 같다). */
  function windowTarget(p: Player): DoorRuntime | null {
    const r = run.current, t = r.indoors.active?.mendTarget(p.x, p.z, false), lt = t && r.exp.target(p.x, p.z);
    return t && !(lt && lt.dist < t.dist) ? t.door : null;
  }
  const windowTargetRef = useRef(windowTarget);
  windowTargetRef.current = windowTarget;

  /** 쉘터의 문·창을 고치기 시작한다(24단계). 재료가 모자라면 알린다. 움직이거나 맞으면 그만둔다. */
  function startMend(d: DoorRuntime) {
    const r = run.current, it = r.indoors.active, plan = it?.mendPlan(d);
    if (!it || !plan || plan.kind === 'full') return;
    const lack = missingItems(r.exp.bag, plan.cost);
    if (lack.length) { pushFeed(L(`${d.def.name}: 재료가 모자란다 · ${costText(lack)}`, `${d.def.name}: Not enough materials · ${costText(lack)}`), 'warn'); sound.play('deny'); return; }
    r.exp.cancel(); r.repair = null; r.using = null;
    r.doorWork = { building: it.def.id, door: d.def.id, kind: 'mend', rebuild: plan.kind === 'rebuild', t: 0, total: plan.time * workMul(player.current), noiseT: 0, outside: false };
  }

  /**
   * 들어가거나 나간다(9단계): 출입문을 열고(닫혀 있었으면), 하던 일을 놓는다. 자리는 화면이 어두워진 사이에 옮긴다
   * (장면 루프가 run.trans를 진행한다).
   */
  function beginTransition(it: Interior, entering: boolean) {
    const r = run.current, d = it.entrance;
    r.exp.cancel(); r.repair = null; r.using = null; r.doorWork = null;
    if (build.current.on) toggleBuild(false);
    if (d.state === 'closed') { d.state = 'open'; it.rebuild(); sound.play('doorOpen'); }
    r.trans = { it, entering, t: 0, swapped: false };
    triggerHeld.current = false;
    dropPress();
    touchAim.current = null;
  }

  /** R(휴대폰은 수리 버튼): 창고·감시탑처럼 F로 다른 일을 하는 구조물을 고친다. */
  function repairAlt() {
    if (!live.current) return;
    const p = player.current;
    if (p.dead || p.swing || p.perch || p.asleep || run.current.using || run.current.repair || run.current.craftWork || run.current.doorWork || run.current.trans) return;
    dropPress();
    const it = run.current.indoors.active;
    if (it) { const d = it.mendTarget(p.x, p.z, true)?.door ?? windowTarget(p); if (d) startMend(d); return; }
    const st = structureTarget(p);
    if (st?.alt === 'refuel') operateFacility(st.s, true);
    else if (st?.alt) startRepair(st.s);
  }
  const repairAltRef = useRef(repairAlt);
  repairAltRef.current = repairAlt;

  /** 든 무기의 닳은 정도를 창에 맞춘다. 휘두르고 쏠 때마다 화면 상태를 바꾸지는 않으므로 창을 열 때 올린다. */
  function syncEquipment() {
    const { eq } = run.current;
    setEquipment({ ...eq, wear: { ...eq.wear } });
  }

  // ── 17단계: 작업대

  /** 작업대가 쓰는 칸들: 가방 먼저, 그다음 서 있는 창고들. */
  const benchSources = (): Bag[] => [run.current.exp.bag, ...run.current.shelter.stores()];

  /** 작업대 일에 걸리는 시간의 배율: 피로, 그리고 발전기가 돌면 전기 공구(18단계). */
  const benchMul = () => workMul(player.current) * (run.current.shelter.power() ? FACILITY.generator.workMul : 1);

  /** 만들기를 시작한다(제작 창에서). 못 하면 까닭을 돌려주고 창을 닫지 않는다. */
  function startCraft(id: string, recipe: RecipeId, n: number): string | null {
    const rc = recipeOf(recipe), check = craftCheck(rc, benchSources());
    if (!check.ok) return check.reason;
    const r = run.current;
    r.exp.cancel(); r.repair = null; r.using = null;
    r.craftWork = { bench: id, recipe, weapon: null, left: n, made: 0, t: 0, total: rc.time * benchMul(), noiseT: 0, verb: rc.verb, loud: rc.loud };
    return null;
  }

  /** 무기 고치기를 시작한다(제작 창에서). 재료는 다 고쳤을 때 쓴다. */
  function startWeaponRepair(id: string, ref: WeaponRef): string | null {
    const r = run.current, w = weaponRepair(ref, benchSources(), r.eq);
    if (!w) return L('고칠 무기가 없다', 'No weapon to repair');
    if (!w.ok) return w.reason;
    r.exp.cancel(); r.repair = null; r.using = null;
    const name = ITEMS[w.item].name;
    r.craftWork = { bench: id, recipe: null, weapon: { ref, item: w.item, dur: durabilityOf(w.item, w.wear), cap: capOf(w.item, w.wear) }, left: 1, made: 0, t: 0, total: w.time * benchMul(), noiseT: 0, verb: L(`${name}${objectParticle(name)} 고치는`, `Repairing ${name}`), loud: true };
    return null;
  }

  // ── 11단계: 차

  /** 손 닿는 차(차체 가장자리까지 잰다). 뒤질 곳이 더 가까우면 null(뒤지기가 먼저). 건물 안·탑 위에서는 없다. */
  function carTarget(p: Player): CarTarget | null {
    const r = run.current;
    if (r.indoors.active || p.perch || r.driving) return null;
    const hit = vehicleAt(r.vehicles, p.x, p.z);
    if (!hit) return null;
    const lt = r.exp.target(p.x, p.z);
    return lt && lt.dist < hit.dist ? null : hit;
  }
  const carTargetRef = useRef(carTarget);
  carTargetRef.current = carTarget;

  /** 손 닿는 버려진 차(19단계). 호스를 가졌을 때만 고른다(없으면 차마다 안내가 뜨지 않게). 뒤질 곳이 있으면 그쪽이 먼저다. */
  function wreckTarget(p: Player): Wreck | null {
    const r = run.current;
    return r.exp.offer(p.x, p.z) || !countItem(r.exp.bag, 'hose') ? null : r.wrecks.near(p.x, p.z);
  }
  const wreckTargetRef = useRef(wreckTarget);
  wreckTargetRef.current = wreckTarget;

  /** 버려진 차에서 F(19단계): 호스로 연료를 뺀다. 비었는지는 잠깐 빨아 봐야 안다. */
  function startSiphon(w: Wreck) {
    const why = siphonBlock(run.current.exp.bag);
    if (why) { pushFeed(`${w.name}: ${why}`, 'warn'); sound.play('deny'); return; }
    startCarWork({ car: null, wreck: w.id, kind: 'siphon', n: 1, total: SIPHON.time * workMul(player.current), verb: L('연료를 빼는', 'Siphoning fuel') });
  }

  /** 시간이 걸리는 차 일을 시작한다(하던 다른 일은 놓는다). */
  function startCarWork(w: Omit<CarWork, 't' | 'noiseT'>) {
    const r = run.current;
    r.exp.cancel(); r.repair = null; r.using = null; r.doorWork = null;
    r.carWork = { ...w, t: 0, noiseT: 0 };
  }

  /** 걸어서 차에 F: 타거나, 열쇠로 열거나, 쇠지렛대로 억지로 연다. 아무것도 없으면 무엇이 필요한지 알린다. */
  function carAct(v: Vehicle) {
    const r = run.current, p = player.current, name = specOf(v).name;
    const a = carAction(v, r.exp.bag, r.eq.weapon);
    if (a === 'board') { board(v); return; }
    if (a === 'locked') {
      sound.play('doorLocked');
      const key = ITEMS[v.lock!].name;
      pushFeed(L(`${name}: 잠겨 있다 · ${key}${subjectParticle(key)} 있거나 쇠지렛대로 억지로 열 수 있다`, `${name}: Locked · Needs ${key}, or force it with a crowbar`), 'warn');
      return;
    }
    if (a === 'unlock') { sound.play('unlock'); startCarWork({ car: v.id, kind: 'unlock', total: 1, n: 0, verb: L('열쇠로 여는', 'Unlocking') }); return; }
    startCarWork({ car: v.id, kind: 'force', total: VEHICLE.forceTime * workMul(p), n: 0, verb: L('억지로 여는', 'Forcing it open') });
  }

  /** 차에 탄다: 몸을 운전석(차 가운데)에 두고, 카메라가 차를 따라가고, 좀비는 차체를 노린다. 시동은 따로 건다. */
  function board(v: Vehicle) {
    const p = player.current, r = run.current;
    r.exp.cancel(); r.repair = null; r.using = null; r.carWork = null;
    if (build.current.on) toggleBuild(false);
    r.driving = v;
    v.speed = 0; v.gear = 'N'; v.braking = false;
    p.x = v.x; p.z = v.z; p.facing = v.heading; p.vx = p.vz = 0;
    r.horde.hull = hullOf(v);
    sceneRef.current?.setDriving(v);
    setDrivingUi(true);
    triggerHeld.current = false; dropPress(); touchAim.current = null; releaseAim.current = null;
    // 걷기 조이스틱은 탈 때 사라진다. 누른 채였으면 손을 뗀 것이 닿지 않으므로 여기서 놓는다(내린 뒤 혼자 걷지 않게).
    stick.current = { x: 0, y: 0 };
    driveTouch.current = { throttle: false, reverse: false, brake: false, left: false, right: false };
    sound.play('doorClose');
    const s = specOf(v);
    pushFeed(L(`${s.name}에 탔다 · ${coarse ? '시동 버튼이나 가속' : 'W(가속)나 R'}로 시동을 건다${v.fuel <= 0 ? ' · 연료가 없다' : lowFuel(v) ? ' · 연료가 적다' : ''}`, `Got in ${s.name} · Start the engine with ${coarse ? 'the engine button or gas' : 'W (gas) or R'}${v.fuel <= 0 ? ' · No fuel' : lowFuel(v) ? ' · Low fuel' : ''}`), 'info');
    markDirty();
  }

  /**
   * 내린다(F, 휴대폰은 내리기): 거의 멈춰 있어야 하고(VEHICLE.exitSpeed), 운전석 쪽부터 막히지 않은 자리를 찾는다. 자리가 없으면
   * 내리지 않고 알린다(벽·차·구조물·좀비 사이에 몸이 끼지 않게). 내리면 시동을 끈다.
   */
  function leaveCar() {
    const p = player.current, r = run.current, v = r.driving;
    if (!v) return;
    if (Math.abs(v.speed) > VEHICLE.exitSpeed) { pushFeed(L(`차를 세워야 내릴 수 있다 · ${coarse ? '브레이크' : 'Space'}`, `Stop the car to get out · ${coarse ? 'Brake' : 'Space'}`), 'warn'); sound.play('deny'); return; }
    const cars = vehicleGrid(r.vehicles, v, [...r.exp.crates.map(supplySolid), ...(r.rescue.state === 'landed' ? [HELI_SOLID] : [])]), blockers = r.shelter.playerGrid, zs = r.horde.alive();
    const spot = exitSpot(v, (x, z) => !overlapsAt(x, z, PLAYER.radius, grid) && !(blockers && overlapsAt(x, z, PLAYER.radius, blockers)) && !overlapsAt(x, z, PLAYER.radius, cars)
      && nav.walkable(x, z) && !crossesSolid(v.x, v.z, x, z, grid) && !(blockers && crossesSolid(v.x, v.z, x, z, blockers)) && !crossesSolid(v.x, v.z, x, z, cars) && !zs.some(zz => Math.hypot(zz.x - x, zz.z - z) < PLAYER.radius + ZOMBIE_TYPES[zz.kind].radius + 0.1));
    if (!spot) { pushFeed(L('내릴 자리가 없다 · 문 옆이 막히지 않은 곳에 차를 세우자', 'No room to get out · Park where the door side is clear'), 'warn'); sound.play('deny'); return; }
    stopEngine(v);
    v.speed = 0; v.steer = 0; v.braking = false;
    r.driving = null;
    r.horde.hull = null;
    p.x = spot.x; p.z = spot.z; p.facing = v.heading; p.vx = p.vz = 0;
    sceneRef.current?.setDriving(null);
    setDrivingUi(false);
    setCarHud(null);
    stick.current = { x: 0, y: 0 };
    driveTouch.current = { throttle: false, reverse: false, brake: false, left: false, right: false };
    sound.play('doorOpen');
    markDirty();
  }
  const leaveCarRef = useRef(leaveCar);
  leaveCarRef.current = leaveCar;

  /** 시동을 건다. 안 되면 이유를 알린다(방전·고장이면 스타터가 딸깍거린다). */
  function tryStart(v: Vehicle) {
    const res = startEngine(v);
    if (!res.ok) { sound.play(res.click ? 'crankFail' : 'deny'); pushFeed(res.reason, 'warn'); return; }
    sound.play('crank', { rate: batteryState(v) === 'weak' ? 0.8 : 1 });
    if (batteryState(v) === 'weak') pushFeed(L('배터리가 약해 시동이 더디다', 'Weak battery, slow to start'), 'info');
    markDirty();
  }
  const tryStartRef = useRef(tryStart);
  tryStartRef.current = tryStart;

  /** R(휴대폰은 시동 버튼): 꺼져 있으면 시동을 걸고, 켜져 있으면 끈다. */
  function toggleEngine() {
    const v = run.current.driving;
    if (!v || !live.current || player.current.dead || player.current.asleep) return;
    sound.unlock();
    if (v.engine === 'off') tryStart(v);
    else { stopEngine(v); sound.play('stall'); markDirty(); }
  }
  const toggleEngineRef = useRef(toggleEngine);
  toggleEngineRef.current = toggleEngine;

  /** 경적(H): 크게 울려 멀리 있는 좀비까지 부른다(미끼로 쓸 수 있다). 너무 자주 울리지는 않는다. */
  function honk() {
    const v = run.current.driving;
    if (!v || !live.current || player.current.dead || player.current.asleep) return;
    sound.unlock();
    if (clock.current.played - hornAt.current < VEHICLE.hornEvery) return;
    hornAt.current = clock.current.played;
    sound.play('horn');
    run.current.horde.noise.emit('horn', v.x, v.z);
  }
  const honkRef = useRef(honk);
  honkRef.current = honk;

  /** 차량 메뉴(T, 휴대폰은 차량 버튼: 트렁크·점검과 수리·주유)를 연다. 잠긴 차는 트렁크도 잠겨 있다. */
  function openCarPanel(v: Vehicle, tab: VehicleTab = 'trunk') {
    const r = run.current;
    if (v.lock) {
      sound.play('doorLocked');
      const key = ITEMS[v.lock].name;
      pushFeed(L(`${specOf(v).name}: 문과 트렁크가 잠겨 있다 · ${key}${subjectParticle(key)} 있어야 한다`, `${specOf(v).name}: Doors and trunk are locked · Needs ${key}`), 'warn');
      return;
    }
    r.exp.cancel(); r.repair = null; r.using = null;
    setCarPanel({ id: v.id, tab, rev: 0 });
    setPanel('vehicle');
  }

  /** 주유기 옆에서 F(걸어서): 가방의 빈 연료통을 채운다(한 통 10L, 주유기에 남은 만큼). */
  function startFill(pump: Pump, n: number) {
    const empty = countItem(run.current.exp.bag, 'emptyCan');
    if (!empty) { pushFeed(L('주유기: 빈 연료통이 있어야 채울 수 있다', 'Gas pump: Needs an empty fuel can to fill'), 'warn'); sound.play('deny'); return; }
    if (pump.fuel < 10) { pushFeed(L('주유기: 남은 휘발유가 10L도 안 된다', 'Gas pump: Less than 10L of gas left'), 'warn'); sound.play('deny'); return; }
    const cans = Math.min(n, empty, Math.floor(pump.fuel / 10));
    startCarWork({ car: null, kind: 'fill', pump: pump.id, total: cans * 10 * VEHICLE.pourPerL, n: cans, verb: L('연료통을 채우는', 'Filling fuel cans') });
  }

  /**
   * 무기를 바꿔 든 뒤(8단계: 가방·퀵슬롯·부서짐): 하던 재장전을 그만두고(탄은 옮기지 않는다), 쏘는 간격을 비우고,
   * 꺼내 드는 동작을 처음부터 한다. 겉모습·화면 상태를 맞추고 저장할 것으로 적는다.
   */
  function afterWeaponChange(draw = true) {
    const r = run.current, eq = r.eq;
    readyToss(null);
    r.arm = newFirearm();
    r.draw = draw && eq.weapon ? 0 : 1;
    aimOff(true);
    triggerHeld.current = false;
    dropPress();
    releaseAim.current = null;
    applyEquipment(player.current, eq);
    sceneRef.current?.dress(eq);
    setEquipment({ ...eq, wear: { ...eq.wear } });
    setBag([...r.exp.bag]);
    // 퀵슬롯·총 화면도 바로(0.1초 갱신을 기다리면 바꾼 뒤에도 앞 총의 재장전 단추가 잠깐 남는다).
    setQuickUi(quickUiOf(r.quick, r.exp.bag, eq, r.torch));
    setGunUi(gunUiOf(eq, r.exp.bag, false));
    markDirty();
  }

  /** 무기 말고 다른 장비(투구·방어구·배낭·조준경)가 바뀌었다: 수치·겉모습·화면을 맞춘다. */
  function afterGear() {
    const { exp, eq } = run.current;
    applyEquipment(player.current, eq);
    sceneRef.current?.dress(eq);
    setBag([...exp.bag]);
    setEquipment({ ...eq, wear: { ...eq.wear } });
    markDirty();
  }

  /** 가방 칸의 무기를 장착한다(가방 창·퀵슬롯이 같이 쓴다). 휘두르는 중이면 못 바꾼다. 결과 문장. */
  function equipSlot(slot: number): string {
    const p = player.current, { exp, eq, arm } = run.current;
    const item = exp.bag[slot]?.item;
    if (!item) return '';
    if (p.swing) return EQUIP_FAIL.swing;
    const isWeapon = itemInfo(item).equip?.slot === 'weapon';
    const wasReloading = isWeapon && cancelReload(arm);
    const done = equipFromBag(exp.bag, eq, slot);
    if (done === 'notEquip') return EQUIP_FAIL.notEquip;
    if (done === 'noRoom') return EQUIP_FAIL.noRoom;
    if (isWeapon) afterWeaponChange();
    else afterGear();
    sound.play(isWeapon && gunOf(eq) ? 'draw' : 'equip');
    const name = ITEMS[item].name;
    return L(`${name}${objectParticle(name)} ${isWeapon ? '꺼내 들었다' : itemInfo(item).equip?.slot === 'pack' ? `멨다 · 가방 ${exp.bag.length}칸` : '장착했다'}${wasReloading ? ' · 장전을 멈췄다' : ''}`, `${isWeapon ? 'Drew' : itemInfo(item).equip?.slot === 'pack' ? 'Put on' : 'Equipped'} ${name}${!isWeapon && itemInfo(item).equip?.slot === 'pack' ? ` · Bag ${exp.bag.length} slots` : ''}${wasReloading ? ' · Reload stopped' : ''}`);
  }

  /** 던질 것을 겨눈다(null이면 거둔다). 들던 무기는 그대로 쥐고 있다. */
  function readyToss(item: ThrowId | null) {
    const t = toss.current;
    t.aim = t.release = null;
    if (t.item === item) return;
    t.item = item;
    if (item) {
      t.last = item;
      aimOff(true);
      cancelReload(run.current.arm);
      sound.play('equip');
    }
    triggerHeld.current = false;
    dropPress();
    touchAim.current = releaseAim.current = null;
    setTossUi(item);
  }
  /** G(휴대폰은 던지기 칸): 겨누기 → 다음 것 → 거두기. */
  function cycleToss() {
    if (!live.current) return;
    const r = run.current, p = player.current;
    if (p.dead || p.asleep || r.driving || r.trans || build.current.on) return;
    // 가방을 연 채로는 던지지 않는다: 닫고 겨눈다.
    if (bagShown.current) setPanel(null);
    const own = THROW_ORDER.filter(id => countItem(r.exp.bag, id) > 0), t = toss.current;
    if (!own.length) { pushFeed(L('던질 것이 없다 · 작업대에서 만들거나 경찰서와 군사시설에서 찾자', 'Nothing to throw · Craft at a workbench or look in the police station and military base'), 'info'); return; }
    const next = t.item ? own[(own.indexOf(t.item) + 1) % own.length] : t.last && own.includes(t.last) ? t.last : own[0];
    // 처음 고른 것까지 한 바퀴 돌면 거둔다.
    if (t.item && next === t.first) { readyToss(null); return; }
    if (!t.item) t.first = next;
    readyToss(next);
  }
  /**
   * 퀵슬롯 i(8단계: 1·2·3 키, 휴대폰은 칸을 누른다). 무기면 바꿔 들고, 먹고 마시고 감는 것이면 그 자리에서 쓴다.
   * 빈 칸·다 떨어진 칸은 알린다. 창이 열려 있거나 멈춘 동안은 부르지 않는다(키 처리기가 막는다).
   */
  function selectQuick(i: number) {
    if (!live.current) return;
    const p = player.current, r = run.current;
    if (p.dead || p.asleep) return;
    setQuickFlash({ i, key: Date.now() });
    const a = quickAction(r.quick, i, r.exp.bag, r.eq);
    if (a.type === 'empty') { pushFeed(L(`퀵슬롯 ${i + 1}이 비었다 · 가방(${coarse ? '배낭 버튼' : 'I'})에서 올리자`, `Quick slot ${i + 1} is empty · Assign from the bag (${coarse ? 'backpack button' : 'I'})`), 'info'); return; }
    if (a.type === 'gone') { pruneQuick(r.quick, r.exp.bag, r.eq); pushFeed(L(`${ITEMS[a.item].name}: 남은 것이 없다`, `${ITEMS[a.item].name}: None left`), 'warn'); sound.play('deny'); return; }
    if (a.type === 'held') return;
    if (a.type === 'torch') { switchTorch(); return; }
    if (a.type === 'throw') { if (!r.driving && !r.trans) { toss.current.first = a.item; readyToss(toss.current.item === a.item ? null : a.item); } return; }
    if (a.type === 'equip') {
      const msg = equipSlot(a.slot);
      if (msg) pushFeed(msg, EQUIP_FAILS.includes(msg) ? 'warn' : 'item');
      return;
    }
    if (r.using) { pushFeed(L(`${ITEMS[r.using.item].name}: 이미 쓰는 중이다`, `${ITEMS[r.using.item].name}: Already in use`), 'info'); return; }
    const u = startUse(p, r.exp.bag, a.slot);
    if ('reason' in u) { pushFeed(`${ITEMS[a.item].name}: ${u.reason}`, 'warn'); sound.play('deny'); return; }
    beginUse(u);
  }
  /** 아이템 쓰기를 시작한다(가방·퀵슬롯·치료 단추): 뒤지기·수리·문과 차에 하던 일·재장전은 그만둔다. 휴대폰의 달리기 켜 두기도 끈다. */
  function beginUse(u: Using) {
    const r = run.current;
    dropPress();
    r.exp.cancel();
    r.repair = null; r.doorWork = null; r.carWork = null;
    cancelReload(r.arm);
    if (touchRun.current) setTouchRun(false);
    if (stickRun.current) setStickRun(false);
    r.using = u;
  }
  /** 쓰던 것을 그만둔다(F·그만두기 단추). 아무것도 잃지 않는다. */
  function stopUse() {
    const u = run.current.using;
    if (!u) return;
    run.current.using = null;
    pushFeed(L(`${ITEMS[u.item].name}: 그만두었다`, `${ITEMS[u.item].name}: Stopped`), 'info');
  }
  /** 치료(31단계: H, 휴대폰은 치료 칸): 지금 알맞은 약을 골라 쓴다. */
  function heal() {
    if (!live.current) return;
    const r = run.current, p = player.current;
    if (p.dead || p.asleep || r.driving || r.using || r.trans) return;
    const at = pickMedicine(p, r.exp.bag);
    if (at < 0) {
      const why = !hasMedicine(r.exp.bag) ? L('약이 없다 · 집 욕실이나 약국을 뒤져 보자', 'No medicine · Search house bathrooms or the pharmacy') : p.health >= PLAYER.maxHealth - 1 ? L('다친 곳이 없다', 'Not hurt') : L('지금 쓸 만한 약이 없다 · 붕대류는 체력 75까지만 낫는다', 'No medicine fits now · Bandages only heal up to 75 health');
      pushFeed(why, 'info'); sound.play('deny');
      return;
    }
    const u = startUse(p, r.exp.bag, at);
    if ('reason' in u) { pushFeed(u.reason, 'warn'); sound.play('deny'); return; }
    beginUse(u);
  }
  const healRef = useRef(heal);
  healRef.current = heal;

  /** 손전등을 켜고 끈다(15단계: L, 퀵슬롯, 가방). 알릴 말을 돌려주고, quiet이 아니면 알림에도 띄운다. */
  function switchTorch(quiet = false): string {
    const r = run.current, p = player.current;
    if (!live.current || p.dead || p.asleep) return '';
    if (r.driving) return L('운전하는 동안에는 손전등을 쓰지 않는다', 'No flashlight while driving');
    const res = toggleTorch(r.torch, r.exp.bag);
    const text = res === 'none' ? L('손전등이 없다 · 집이나 관리실을 뒤져 보자', 'No flashlight · Search houses or the office') : res === 'empty' ? L('손전등에 넣을 건전지가 없다', 'No batteries for the flashlight')
      : res === 'loaded' ? L('새 건전지를 넣고 손전등을 켰다', 'Loaded a fresh battery and turned the flashlight on') : res === 'on' ? L('손전등을 켰다', 'Flashlight on') : L('손전등을 껐다', 'Flashlight off');
    const failed = res === 'none' || res === 'empty';
    sound.play(failed ? 'deny' : 'equip');
    if (!quiet && (failed || res === 'loaded')) pushFeed(text, failed ? 'warn' : 'item');
    if (!failed) markDirty();
    if (res === 'loaded') setBag([...r.exp.bag]);
    setQuickUi(quickUiOf(r.quick, r.exp.bag, r.eq, r.torch));
    return text;
  }
  const switchTorchRef = useRef(switchTorch);
  switchTorchRef.current = switchTorch;

  const selectQuickRef = useRef(selectQuick);
  selectQuickRef.current = selectQuick;

  /** 재장전(8단계: R, 휴대폰은 재장전 버튼). 총이 아니면 아무것도 하지 않는다. 못 하면 까닭을 알린다. */
  function reload() {
    if (!live.current) return;
    const p = player.current, r = run.current, g = gunOf(r.eq);
    if (!g || p.dead || p.asleep) return;
    const reserve = countItem(r.exp.bag, g.ammo), mag = r.eq.wear.mag ?? 0;
    const c = canReload(r.arm, g, mag, reserve);
    if (!c.ok) {
      if (!r.arm.reload) { pushFeed(c.reason, mag >= g.mag ? 'info' : 'warn'); if (mag < g.mag) sound.play('deny'); }
      return;
    }
    startReload(r.arm, g, mag, reserve, p);
    stopUse();
    r.exp.cancel();
    sound.play('reloadStart');
    // 건물 안이면 그 건물 무리가 듣는다(9단계).
    (r.indoors.active?.horde.noise ?? r.horde.noise).emit('reload', p.x, p.z);
  }
  const reloadRef = useRef(reload);
  reloadRef.current = reload;

  /**
   * R(8단계): 창고·감시탑을 고칠 수 있으면(안내에 "R 수리"가 뜬다) 고치고, 아니면 재장전. 탑 위에서는 늘 재장전.
   * 11단계: 차에 탔으면 시동 걸기·끄기. 차 옆이어도 걸어서는 차량 메뉴를 열지 않는다(총을 든 채 차 옆에서 재장전하려다
   * 메뉴가 열리지 않게). 차량 메뉴는 T(carMenu)다.
   */
  function pressR() {
    const p = player.current;
    if (run.current.driving) { toggleEngine(); return; }
    const gun = gunOf(run.current.eq), st = !p.perch && gun ? structureTarget(p) : null;
    // 발전기 옆에서 싸우다 장전하려는데 연료를 붓지 않게, 장전할 것이 있으면 장전이 먼저다(18단계).
    const loads = !!gun && canReload(run.current.arm, gun, run.current.eq.wear.mag ?? 0, countItem(run.current.exp.bag, gun.ammo)).ok;
    // 24단계: 쉘터의 상한 현관문 앞에서도 장전이 먼저고, 장전할 것이 없으면 문을 고친다.
    if (!gun || (!loads && run.current.indoors.active?.mendTarget(p.x, p.z, true)) || (st?.alt && !(st.alt === 'refuel' && loads))) repairAlt();
    else reload();
  }
  const pressRRef = useRef(pressR);
  pressRRef.current = pressR;

  /** T(11단계, 휴대폰은 차량 버튼): 손 닿는 차의 차량 메뉴. 탄 동안·다른 일을 하는 동안은 열지 않는다. */
  function carMenu() {
    const p = player.current;
    if (!live.current || p.dead || p.asleep || run.current.carWork || run.current.craftWork || run.current.driving) return;
    const car = carTarget(p);
    if (car) openCarPanel(car.v);
  }
  const carMenuRef = useRef(carMenu);
  carMenuRef.current = carMenu;

  /** 건설 모드를 켜고 끈다. 쉘터 둘레에서만 켠다. 감시탑 위·쓰러진 뒤에는 켜지 않는다. */
  function toggleBuild(on = !build.current.on) {
    const p = player.current, b = build.current;
    if (on) {
      if (!live.current || p.dead || p.perch || p.asleep) return;
      if (run.current.driving) { pushFeed(L('차에서 내려야 지을 수 있다', 'Get out of the car to build'), 'warn'); sound.play('deny'); return; }
      if (!nearShelter(p.x, p.z)) { pushFeed(L('건설은 쉘터 마당에서만 할 수 있다', 'You can only build in the shelter yard'), 'warn'); sound.play('deny'); return; }
      run.current.exp.cancel();
      run.current.repair = null;
      run.current.craftWork = null;
    }
    b.on = on; b.place = false; b.key = ''; b.armed = null;
    dropPress();
    setBuilding(on);
    const scene = sceneRef.current;
    scene?.showBuildArea(on);
    if (!on) { scene?.setGhost(null); scene?.setStructureFocus(null); }
  }
  const toggleBuildRef = useRef(toggleBuild);
  toggleBuildRef.current = toggleBuild;

  /** 건설 창에서 고른다(같은 것을 또 고르면 그대로). */
  function pickBuild(kind: BuildPick) {
    const b = build.current;
    b.kind = kind; b.key = ''; b.armed = null;
    setBuildUi(u => ({ ...u, kind }));
  }
  const pickBuildRef = useRef(pickBuild);
  pickBuildRef.current = pickBuild;

  /** 90° 돌린다. */
  function rotateBuild() {
    const b = build.current;
    b.rot = (b.rot + 1) % 4; b.key = '';
    setBuildUi(u => ({ ...u, rot: b.rot }));
  }
  const rotateBuildRef = useRef(rotateBuild);
  rotateBuildRef.current = rotateBuild;

  /** 공격 버튼. 소리 장치는 사용자의 첫 입력에서 깨운다(브라우저 자동 재생 규칙). */
  function attack() {
    sound.unlock();
    // 가방을 연 동안에는 공격하지 않는다(휴대폰에서 발사 단추를 누른 채 가방을 열고 손을 떼도).
    if (live.current && !bagShown.current) attackPress.current = true;
  }
  const tossRef = useRef(cycleToss);
  tossRef.current = cycleToss;
  const readyTossRef = useRef(readyToss);
  readyTossRef.current = readyToss;
  const attackRef = useRef(attack);
  attackRef.current = attack;

  function togglePanel(next: Exclude<Panel, 'note' | null>) {
    if (screen !== 'play' || paused || ended) return;
    if (next === 'bag') { syncEquipment(); readyToss(null); }
    setPanel(p => (p === next ? null : p === null ? next : p));
  }
  const toggleRef = useRef(togglePanel);
  toggleRef.current = togglePanel;

  /** 지금 주울 수 있는 것의 목록. 차·탑·잠·드나드는 중에는 비운다. */
  function nearRows(): NearRow[] {
    const r = run.current, p = player.current;
    if (p.dead || p.asleep || p.perch || r.driving || r.trans) return [];
    return r.exp.nearby(p.x, p.z).flatMap(l => {
      const items = r.exp.itemsOf(l.id);
      return items.length ? [{ id: l.id, item: items[0].item, n: items[0].n, more: items.length - 1, fits: r.exp.takes(items) }] : [];
    }).sort((a, b) => byKind(a.item, b.item) || (a.id < b.id ? -1 : 1));
  }
  function refreshNear() {
    const rows = nearRows();
    setNear(old => (sameRows(old, rows) ? old : rows));
  }
  const refreshNearRef = useRef(refreshNear);
  refreshNearRef.current = refreshNear;
  const pickedRef = useRef<(ev: SearchEvent, quiet?: boolean) => void>(() => {});
  /** 목록에서 고른 것을 줍는다. 못 주웠으면 까닭을 돌려준다. */
  function takeNear(id: string, quiet = false): string {
    const { exp } = run.current, p = player.current;
    const ev = nearRows().some(r => r.id === id) ? exp.take(id, p.x, p.z) : null;
    if (!ev || ev.type !== 'looted') return L('손이 닿지 않는다', 'Out of reach');
    if (ev.added.length || ev.mounted.length) pickedRef.current(ev, quiet);
    else if (!quiet) sound.play('deny');
    refreshNear();
    return ev.left.length ? L('가방이 가득 찼다. 가방에 한 칸을 비우자.', 'Bag is full. Free a slot in the bag.') : '';
  }

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      sound.unlock();
      if (e.code === 'KeyI' || e.code === 'KeyM') {
        // 가방·지도는 그 창이 열려 있을 때도 같은 키로 닫는다.
        if (e.repeat) return;
        if (e.code === 'KeyI') tabBag.current = false;
        toggleRef.current(e.code === 'KeyI' ? 'bag' : 'map');
        return;
      }
      if (!live.current || isKitDialogOpen()) return;
      // 28단계: Tab으로 가방을 열고, 그렇게 연 가방은 Tab으로 닫는다(I로 연 가방에서는 Tab이 단추 사이를 옮긴다).
      if (e.code === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && (!bagShown.current || tabBag.current)) {
        e.preventDefault();
        if (e.repeat) return;
        tabBag.current = !bagShown.current;
        toggleRef.current('bag');
        return;
      }
      // 21단계: 가방을 연 채로는 이동(차에 탔으면 운전과 Space 브레이크)과 F만 받는다. 걸을 때 Space·Enter는 가방 창의 단추가 쓴다.
      if (bagShown.current) {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.code === 'KeyF') { e.preventDefault(); if (!e.repeat && !build.current.on) interactRef.current(); return; }
        if (GAME_KEYS.has(e.code) || (e.code === 'Space' && run.current.driving)) { e.preventDefault(); keys.current.add(e.code); }
        return;
      }
      // 11단계: 차에 탔으면 WASD·QE·방향키는 화면 방향 운전, Space는 브레이크, F 내리기, R 시동, H 경적, Z 쪽잠. 공격·건설·퀵슬롯은 하지 않는다.
      if (run.current.driving) {
        if (e.code === 'KeyF') { e.preventDefault(); if (!e.repeat) interactRef.current(); return; }
        if (e.code === 'KeyR') { e.preventDefault(); if (!e.repeat) toggleEngineRef.current(); return; }
        if (e.code === 'KeyH') { e.preventDefault(); honkRef.current(); return; }
        if (e.code === 'KeyZ') { e.preventDefault(); if (!e.repeat) napRef.current(); return; }
        if (e.code === 'Space' || GAME_KEYS.has(e.code)) { e.preventDefault(); keys.current.add(e.code); }
        return;
      }
      // 건설 모드(6단계): B·Esc로 닫고, 숫자·Z·X·C·V로 고르고, R로 돌리고, F·Space·Enter로 놓는다.
      if (e.code === 'KeyB') { e.preventDefault(); if (!e.repeat) toggleBuildRef.current(); return; }
      if (build.current.on) {
        if (e.code === 'Escape') { e.preventDefault(); toggleBuildRef.current(false); return; }
        const pick = BUILD_KEYS[e.code];
        if (pick) { e.preventDefault(); pickBuildRef.current(pick); return; }
        if (e.code === 'KeyR') { e.preventDefault(); if (!e.repeat) rotateBuildRef.current(); return; }
        if (e.code === 'KeyF' || e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (!e.repeat) build.current.place = true; return; }
      }
      // 8단계: 1·2·3은 퀵슬롯(건설 모드에서는 위에서 구조물 고르기로 먼저 받는다). R은 수리 또는 재장전. T는 차량 메뉴(11단계).
      if (!build.current.on && e.code in QUICK_KEYS) { e.preventDefault(); if (!e.repeat) selectQuickRef.current(QUICK_KEYS[e.code]); return; }
      if (e.code === 'KeyR') { e.preventDefault(); if (!e.repeat) pressRRef.current(); return; }
      if (e.code === 'KeyG' && !build.current.on) { e.preventDefault(); if (!e.repeat) tossRef.current(); return; }
      if (e.code === 'KeyH' && !build.current.on) { e.preventDefault(); if (!e.repeat) healRef.current(); return; }
      if (e.code === 'KeyV' && !build.current.on) { e.preventDefault(); if (!e.repeat) toggleSight(); return; }
      if (e.code === 'KeyL') { e.preventDefault(); if (!e.repeat) switchTorchRef.current(); return; }
      if (e.code === 'KeyT' && !build.current.on) { e.preventDefault(); if (!e.repeat) carMenuRef.current(); return; }
      if (e.code === 'KeyF') { e.preventDefault(); if (!e.repeat) interactRef.current(); return; }
      if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) { attackRef.current(); triggerHeld.current = true; } return; }
      if (!GAME_KEYS.has(e.code)) return;
      e.preventDefault();
      keys.current.add(e.code);
    };
    const up = (e: KeyboardEvent) => { keys.current.delete(e.code); if (e.code === 'Space') triggerHeld.current = false; if (e.code === 'KeyF') releaseRef.current(); };
    // 창을 벗어나면 키를 뗀 것을 알 수 없으니 뗀 것으로 본다.
    const blur = () => releaseRef.current();
    // 마우스 단추를 캔버스 밖에서 놓아도 방아쇠와 조준을 놓는다. 두 단추를 함께 누르다 하나만 놓으면 pointerup이 아니라
    // pointermove(button이 -1이 아님)로 온다.
    const mouseUp = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      if (e.button === 0 && !(e.buttons & 1)) triggerHeld.current = false;
      if (e.button === 2 && !(e.buttons & 2)) sight.current.hold = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    window.addEventListener('pointerup', mouseUp);
    window.addEventListener('pointermove', mouseUp);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); window.removeEventListener('pointerup', mouseUp); window.removeEventListener('pointermove', mouseUp); };
  }, []);

  /**
   * 게임패드(gamepad.ts). 프레임마다 읽어 단추는 같은 일을 하는 키보드 키로 바꿔 보내고(걷기·운전·건설·가방의 규칙이 그대로 쓰인다),
   * 스틱·트리거·창 안 초점 옮기기만 직접 한다. 멈춘 동안과 처음 화면에서도 돌아야 해서 게임의 프레임 고리와 따로 돈다.
   */
  const padMove = useRef({ x: 0, y: 0 });
  const [padOn, setPadOn] = useState(false);
  const padOnRef = useRef(false);
  const toggleRunRef = useRef(() => {});
  toggleRunRef.current = () => setTouchRun(!touchRun.current);
  const stopRunRef = useRef(() => {});
  stopRunRef.current = () => { if (touchRun.current) setTouchRun(false); };
  useEffect(() => {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
    const IDLE: PadRead = { move: { x: 0, y: 0 }, aim: { x: 0, y: 0 }, down: new Set() };
    const TABBABLE = 'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])';
    const order = [...new Set(Object.values(BUILD_KEYS))];
    let raf = 0, last = performance.now(), before: ReadonlySet<PadButton> = IDLE.down, aiming = false, greeted = false;
    const held = new Map<PadButton, PadAction>(), cross = new DirRepeat(), tilt = new DirRepeat();
    const send = (type: 'keydown' | 'keyup', code: string) => window.dispatchEvent(new KeyboardEvent(type, { code, key: keyOfCode(code), bubbles: true, cancelable: true }));
    /** 초점을 옮길 범위: 맨 위의 가운데 창, 없으면 처음 화면의 메뉴나 열린 가방. */
    const scope = (): HTMLElement | null => {
      const open = [...document.querySelectorAll<HTMLDialogElement>('.dz-app dialog[open]')];
      return open.filter(d => d.matches(':modal')).pop() ?? (onScreen.current !== 'play' ? document.querySelector<HTMLElement>('.dz-menu') : open.pop() ?? null);
    };
    const move = (dir: 'up' | 'down' | 'left' | 'right') => {
      const root = scope();
      if (!root) return;
      const list = [...root.querySelectorAll<HTMLElement>(TABBABLE)].filter(el => el.getClientRects().length > 0);
      const active = document.activeElement, from = list.indexOf(active as HTMLElement);
      // 음량 막대는 좌우로 값을 바꾼다.
      if (from >= 0 && active instanceof HTMLInputElement && active.type === 'range' && (dir === 'left' || dir === 'right')) {
        if (dir === 'left') active.stepDown(); else active.stepUp();
        active.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
      const to = focusStep(list.map(el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }), from, dir);
      list[to]?.focus();
    };
    const press = (a: PadAction) => {
      if ('key' in a) { send('keydown', a.key); return; }
      if ('nav' in a) return;
      if (a.do === 'confirm') {
        const root = scope(), active = document.activeElement;
        if (root && active instanceof HTMLElement && active !== root && root.contains(active)) { active.click(); return; }
        // 초점이 없으면 그 화면의 으뜸 단추를 누른다(처음 화면의 시작 단추는 월드를 짓는 동안 꺼져 있어 초점을 잃는다).
        const main = root?.querySelector<HTMLElement>('[data-kit-autofocus]:not(:disabled)');
        if (main) { main.focus(); main.click(); } else move('down');
      } else if (a.do === 'back') {
        const top = scope();
        if (top instanceof HTMLDialogElement && top.matches(':modal')) top.close();
      } else if (a.do === 'prev' || a.do === 'next') {
        const at = order.indexOf(build.current.kind);
        pickBuildRef.current(order[(at + (a.do === 'next' ? 1 : order.length - 1)) % order.length]);
      } else if (!live.current) return;
      else if (a.do === 'run') toggleRunRef.current();
      else if (a.do === 'sight') { if (toss.current.item) readyTossRef.current(null); else sight.current.hold = true; }
      else if (toss.current.item) { toss.current.release = toss.current.aim ?? 'tap'; attackRef.current(); }
      else { attackRef.current(); triggerHeld.current = true; }
    };
    const release = (a: PadAction) => {
      if ('key' in a) send('keyup', a.key);
      else if ('do' in a && a.do === 'attack') triggerHeld.current = false;
      else if ('do' in a && a.do === 'sight') sight.current.hold = false;
    };
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      // 창이 초점을 잃으면 읽지 않는다: 브라우저는 보이기만 하는 창에도 패드 값을 줘서, 다른 프로그램에서 쓰는 패드가 게임을 움직인다.
      const pad = document.hasFocus() ? pickPad(navigator.getGamepads()) : null, r = pad ? readPad(pad) : IDLE;
      if (padBusy(r) && !padOnRef.current) {
        padOnRef.current = true;
        setPadOn(true);
        // 멈춰 있던 마우스 커서가 겨눌 곳을 가로채지 않게 한다.
        pointer.current = null;
        if (!greeted && onScreen.current === 'play') { greeted = true; pushFeedRef.current(L('게임패드로 조작한다 · 단추는 일시정지(Menu)의 게임 방법에 있다', 'Gamepad controls · Buttons are under How to play in pause (Menu)'), 'info'); }
      }
      if (!padOnRef.current && !held.size) {
        // 패드를 놓았으면 남은 이동·겨눔을 지운다.
        before = r.down;
        padMove.current = IDLE.move;
        if (aiming) { aiming = false; touchAim.current = null; toss.current.aim = null; }
        return;
      }
      const ctx = isKitDialogOpen() || onScreen.current !== 'play' ? 'panel' : bagShown.current ? 'bag' : run.current.driving ? 'drive' : build.current.on ? 'build' : 'walk';
      padMove.current = ctx === 'panel' ? IDLE.move : r.move;
      // 오른쪽 스틱: 민 쪽을 겨눈다(화면 방향 → 월드 방향). 던질 것을 들었으면 밀수록 멀리.
      const al = Math.hypot(r.aim.x, r.aim.y);
      if (al > 0 && ctx === 'walk') {
        const w = screenToWorld(r.aim.x / al, r.aim.y / al, CAMERA.yaw), dir = Math.atan2(w.x, w.z);
        pointer.current = null;
        if (toss.current.item) toss.current.aim = { dir, far: Math.max(0.12, Math.min(1, al)) }; else touchAim.current = dir;
        aiming = true;
      } else if (aiming) { aiming = false; touchAim.current = null; toss.current.aim = null; }
      // 창에서는 오른쪽 스틱으로 긴 글을 민다(게임 방법처럼 누를 것이 없는 곳도 읽을 수 있게).
      if (ctx === 'panel' && r.aim.y !== 0) {
        const root = scope();
        const box = root && [root, ...root.querySelectorAll<HTMLElement>('*')].find(el => el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(el).overflowY));
        if (box) box.scrollTop += r.aim.y * 900 * dt;
      }
      for (const [b, a] of held) if (!r.down.has(b)) { held.delete(b); release(a); }
      for (const b of r.down) {
        if (before.has(b)) continue;
        const a = PAD_LAYOUT[ctx][b];
        if (a) { held.set(b, a); press(a); }
      }
      before = r.down;
      // 창 안 옮기기: 십자는 누르고 있으면 되풀이하고, 가운데 창·처음 화면에서는 왼쪽 스틱으로도 옮긴다.
      let want: 'up' | 'down' | 'left' | 'right' | null = null;
      for (const a of held.values()) if ('nav' in a) want = a.nav;
      const byCross = cross.step(want, dt), byTilt = tilt.step(ctx === 'panel' ? stickDir(r.move.x, r.move.y) : null, dt);
      if (byCross) move(byCross); else if (byTilt) move(byTilt);
    };
    raf = requestAnimationFrame(tick);
    // 키보드나 마우스를 쓰면 화면의 단추 이름을 키보드로 되돌린다(패드가 보낸 키는 isTrusted가 아니다).
    // L3로 켜 둔 달리기도 끈다(넓은 화면에는 끌 단추가 없다).
    const off = (e: Event) => { if (e.isTrusted && padOnRef.current && (!(e instanceof PointerEvent) || e.pointerType === 'mouse')) { padOnRef.current = false; setPadOn(false); stopRunRef.current(); } };
    window.addEventListener('keydown', off, true);
    window.addEventListener('pointerdown', off, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', off, true);
      window.removeEventListener('pointerdown', off, true);
      for (const a of held.values()) release(a);
      padMove.current = { x: 0, y: 0 };
    };
  }, []);

  // 장면 하나를 만들어 화면이 바뀌어도 그대로 쓴다. 메뉴에서는 월드가 배경으로 보인다.
  useEffect(() => {
    const host = stage.current;
    if (!host) return;
    const el = document.createElement('canvas');
    el.className = 'dz-canvas';
    el.setAttribute('aria-label', L('폐허가 된 주택가를 내려다보는 3D 화면', 'A 3D top-down view of a ruined neighborhood'));
    host.appendChild(el);
    const failed = () => { el.remove(); setRenderError(L('3D 화면을 시작할 수 없어요. 브라우저 설정에서 하드웨어 가속을 켠 뒤 다시 열어 주세요.', 'Could not start the 3D view. Turn on hardware acceleration in your browser settings and reopen.')); };
    let made: DeadZoneScene;
    try { made = new DeadZoneScene(el, world, ALL_LOOTABLES, { quality: parseQualityChoice(settingsStore.get().games[GAME_ID]?.extra?.quality) }); }
    catch { failed(); return; }
    /**
     * 월드 그림은 조금씩 나눠 짓는다(scene.build). 그사이 처음 화면과 진행 막대가 그려지고 버튼이 눌린다. 다 지으면 begin이
     * 프레임 고리를 돌리기 시작한다. 짓는 도중 화면을 떠나면 짓던 것을 버린다.
     */
    let left = false, stop: (() => void) | null = null;
    setBuilt(0);
    // 아래는 다 지은 장면으로 프레임 고리를 돌린다(들여쓰기는 나눠 짓기 전 그대로 두었다).
    const begin = (scene: DeadZoneScene): (() => void) => {
    sceneRef.current = scene;
    scene.shakeScale = SHAKE_GAIN[shakeRef.current];
    // 짓는 동안 바꾼 화면 품질을 넣는다(같으면 그대로 둔다).
    const picked = parseQualityChoice(settingsStore.get().games[GAME_ID]?.extra?.quality);
    if (scene.quality.choice !== picked) scene.setQualityChoice(picked);
    // 28단계: 가방·퀵슬롯에 쓸 아이템 그림을 처음 화면이 뜬 뒤에 한 번 그린다. 못 그려도 기호로 보인다.
    const thumbs = window.setTimeout(() => { try { drawThumbs(scene.renderer); } catch { /* 기호로 보인다 */ } }, 400);
    run.current.painter ??= new MapPainter(world, OUTDOOR_LOOTABLES, run.current.exp);
    let raf = 0, previous = 0, hudTime = 0, perfTime = 0;
    let last: Hud | null = null, lastPrompt = '';
    /** 맞힌 순간 잠깐 멈추기, 발소리·뒤지는 소리의 간격, 좀비가 이따금 내는 소리. */
    let safeSeen: { it: Interior | null; safe: boolean } = { it: null, safe: false };
    /** 지금 화면에 알린 조준경(바뀔 때만 React로 올린다). */
    let shownSight: OpticId | 'iron' | null = null;
    let hitStop = 0, stepT = 0, searchT = 0, moanT = 3, tiredT = 0, hurtNow = false, screamT = 0;
    /**
     * 8단계: 지금 맞힌 것이 총알인가(총은 맞힐 때 세상을 멈추지 않는다. 이어 쏘면 끊겨 보인다), 근접 무기의 맞는 소리,
     * 빈 탄창 알림 간격.
     */
    let shooting = false, hitWith: WeaponId = 'fists', hitSound: { hit: DeadZoneSound; kill: DeadZoneSound } = { hit: 'hit', kill: 'kill' }, dryT = 0;
    const needEv: NeedEvent[] = [];
    const fatigueEv: FatigueEvent[] = [];
    const torchEv: TorchEvent[] = [];
    const onTorch = (e: TorchEvent) => {
      markDirty();
      if (e === 'low') pushFeed(L('손전등 불빛이 약해진다 · 건전지가 거의 닳았다', 'Flashlight is dimming · Battery almost dead'), 'warn');
      else if (e === 'swap') { setBag([...run.current.exp.bag]); sound.play('equip'); pushFeed(L(`손전등에 새 건전지를 넣었다 · 남은 건전지 ${countItem(run.current.exp.bag, BATTERY_ITEM)}개`, `Loaded a fresh battery in the flashlight · Batteries left ${countItem(run.current.exp.bag, BATTERY_ITEM)}`), 'item'); }
      else if (e === 'dead') { sound.play('deny'); pushFeed(L('손전등이 꺼졌다 · 건전지가 다 닳았다', 'Flashlight went out · Battery is dead'), 'warn'); }
    };
    const raidEv: RaidEvent[] = [];
    // 20단계: 보급 순환을 살필 때까지 남은 시간.
    let restockT = 0;
    const latch = new DiagonalLatch();
    /** 화면 가장자리 어둠의 지난 세기(바뀔 때만 DOM을 건드린다). */
    let veil = -1;
    const hev: HordeEvent[] = [];
    /**
     * 9단계: 건물 안에 있을 때 바깥 무리가 낸 사건, 실내의 사건(따라온 좀비·두드림), 바깥 무리에 넘기는 플레이어 대역
     * (문 앞에 서 있고, 보이지도 맞지도 않는다), 두드림 알림 간격.
     */
    const hevOut: HordeEvent[] = [];
    const indEv: IndoorEvent[] = [];
    const ghost: Player = { ...newPlayer(world), hidden: true };
    let bangT = 0, breachT = 0;
    /** 지도에 함께 그릴 것: 지은 구조물, 감시탑 위라면 살피는 반지름 안의 좀비. */
    let marks: { shelter: Shelter | null; version: number; list: NonNullable<MapExtras['structures']> } = { shelter: null, version: -1, list: [] };
    const carMarks: MapCar[] = [];
    const seenAt = (x: number, z: number) => run.current.exp.isExplored(x, z);
    /** 아직 열지 않은 보급품(29단계): 내려오는 중이거나 땅에 있다. 지도와 나침반이 같이 쓴다. */
    const supplyAt = () => run.current.supply.mark(clock.current.game, id => run.current.exp.status(id));
    const mapExtras = (p: Player): MapExtras => {
      const { shelter, horde } = run.current;
      // 구조물 표시는 쉘터가 바뀔 때만 다시 만든다.
      if (marks.shelter !== shelter || marks.version !== shelter.version) {
        marks = { shelter, version: shelter.version, list: shelter.structures.map(s => ({ x: s.x, z: s.z, ...footprint(s.kind, s.rot), broken: s.hp <= 0 })) };
      }
      const structures = marks.list, mark = markRef.current;
      // 11단계: 찾은 차와 탄 차(같은 배열을 다시 채운다).
      const cars = mapCars(run.current.vehicles, run.current.driving, seenAt, carMarks);
      const supply = supplyAt();
      const bosses = knownBosses(horde, regionsSeen.current, shelter.stage()), rescue = run.current.rescue.mark(horde.bossesDown);
      if (!p.perch) return { structures, cars, mark, supply, bosses, rescue };
      const r = BUILD.watchRadius;
      return { structures, cars, mark, supply, bosses, rescue, watch: { x: p.x, z: p.z, r }, threats: horde.alive().filter(z => Math.hypot(z.x - p.x, z.z - p.z) <= r) };
    };
    /** 구조물마다 "공격받고 있다"를 마지막으로 알린 게임 시각(같은 것을 거듭 알리지 않게). */
    const warnedAt = new Map<string, number>();
    /** warnedAt이 어느 판의 쉘터 것인가(새 판은 구조물 ID와 게임 시간이 처음부터라 비운다). */
    let warnedFor: Shelter | null = null;
    /** 짓지 못한다는 알림의 간격(누를 때마다 쏟아지지 않게). */
    let denyT = 0;
    /**
     * 11단계: 엔진 소리, 운전 사건, 차 소음·부딪힘 알림·두드림 알림의 간격, 지난 프레임에 가속을 누르고 있었는가(새로 누르면
     * 시동을 건다), 차 충돌 격자(세워 둔 차 모두: 걸어 다니는 몸·좀비가 부딪는다 / 탄 차를 뺀 것: 운전할 때 부딪는다).
     * 격자는 차 목록·탄 차가 바뀌거나 탄 차가 움직였을 때만 다시 만든다.
     */
    const engineLoop = new EngineLoop(), genLoop = new EngineLoop(0);
    /** 33단계: 배경 소리와 긴장 음악, 천둥까지 남은 초. */
    const calmMood = () => ({ tension: 0, ambient: 4, note: 12, last: 0, pulse: 0, thunder: 8 });
    const air = new Ambience(), mood = calmMood();
    /** (x, z)에서 난 소리의 방향. ear는 듣는 자리. */
    const panOf = (x: number, z: number, ear: { x: number; z: number } = player.current) => soundPan(x - ear.x, z - ear.z, CAMERA.yaw);
    let genNoiseT = 0, rotorT = 0;
    const rescueEv: RescueEvent[] = [], rescueView: RescueView = { heli: null, gone: 0, smoke: false, focus: false };
    const dev: DriveEvent[] = [];
    let carNoiseT = 0, crashT = 0, clawT = 0, wasThrottle = false;
    const carGrids = { list: null as readonly Vehicle[] | null, car: null as Vehicle | null, x: 0, z: 0, h: 0, all: null as SolidGrid | null, others: null as SolidGrid | null, crate: null as Lootable | null, heli: false };
    const syncCarGrids = (list: readonly Vehicle[], car: Vehicle | null) => {
      const g = carGrids, crate = run.current.exp.crates[0] ?? null, heli = run.current.rescue.state === 'landed', more = [...(crate ? [supplySolid(crate)] : []), ...(heli ? [HELI_SOLID] : [])];
      if (g.list !== list || g.car !== car || g.crate !== crate || g.heli !== heli) { g.list = list; g.car = car; g.crate = crate; g.heli = heli; g.others = car ? vehicleGrid(list, car, more) : null; g.all = null; }
      if (!g.all || (car && Math.abs(car.x - g.x) + Math.abs(car.z - g.z) + Math.abs(car.heading - g.h) > 0.03)) {
        g.all = vehicleGrid(list, null, more);
        if (car) { g.x = car.x; g.z = car.z; g.h = car.heading; }
      }
      return g;
    };

    /** 막 세운 자리에 놓여 있던 것을 발밑으로 치운다(27단계). */
    const clearUnder = (s: Structure, p: Player) => {
      const { w, d } = footprint(s.kind, s.rot), n = run.current.exp.shove(s.x, s.z, w, d, p.x, p.z);
      if (n) pushFeed(L(`그 자리에 있던 것 ${n}개를 발밑으로 치웠다`, `Moved ${n} things from that spot to your feet`), 'info');
    };

    /**
     * 건설 모드 한 프레임(6단계): 미리보기 자리를 잡고(마우스 조준점, 없으면 몸 앞), 자리·방향·종류가 바뀌었거나
     * 0.25초가 지났을 때만 다시 판정한다(좀비가 걸어 들어올 수 있으므로 가끔은 다시 본다). 놓기를 눌렀으면 놓는다.
     */
    const buildFrame = (p: Player, aim: { x: number; z: number } | null, dt: number) => {
      const b = build.current, { shelter, exp, horde } = run.current;
      b.t += dt;
      denyT = Math.max(0, denyT - dt);
      // 자리: 조준점(몸에서 BUILD.range 안으로 당긴다), 없으면 바라보는 쪽 앞.
      let ax: number, az: number;
      if (aim) {
        const dx = aim.x - p.x, dz = aim.z - p.z, dl = Math.hypot(dx, dz), k = dl > BUILD.range ? BUILD.range / dl : 1;
        ax = p.x + dx * k; az = p.z + dz * k;
      } else {
        // 바라보는 쪽으로 잰 구조물의 두께(옆을 보고 돌려 놓으면 폭이 두께가 된다).
        const fp = b.kind === 'demolish' ? { w: 1, d: 1 } : footprint(b.kind, b.rot);
        const depth = Math.abs(Math.sin(p.facing)) * fp.w + Math.abs(Math.cos(p.facing)) * fp.d;
        const ahead = PLAYER.radius + BUILD.ahead + depth / 2;
        ax = p.x + Math.sin(p.facing) * ahead; az = p.z + Math.cos(p.facing) * ahead;
      }
      const bodies = [{ x: p.x, z: p.z, r: PLAYER.radius }, ...horde.alive().map(z => ({ x: z.x, z: z.z, r: ZOMBIE_TYPES[z.kind].radius }))];
      let ui: BuildUi;
      if (b.kind === 'demolish') {
        const t = shelter.target(ax, az, 0.9);
        b.target = t?.id ?? null;
        if (b.armed && (b.armed.id !== b.target || clock.current.played - b.armed.t > 3)) b.armed = null;
        scene.setGhost(null);
        scene.setStructureFocus(b.target, true);
        const name = t ? STRUCTURES[t.kind].name : '', back = t ? shelter.salvage(t) : [];
        const spill = t ? shelter.spill(t) : 0, lost = spill >= 0.1 ? L(` · 남은 연료 ${spill.toFixed(1)}L는 버린다`, ` · Remaining ${spill.toFixed(1)}L of fuel is lost`) : '';
        ui = { kind: 'demolish', rot: b.rot, target: b.target, ok: !!t, reason: !t ? L('철거할 구조물을 가리키자', 'Point at a structure to demolish') : b.armed ? L(`한 번 더 누르면 ${name}${objectParticle(name)} 철거한다${lost}`, `Press again to demolish ${name}${lost}`) : t.hp <= 0 ? L(`${name} 잔해 · 치우기만 한다`, `${name} rubble · Clears it only`) : L(`${name} · ${back.length ? `철거하면 ${back.map(stackText).join(', ')} 돌려받음` : '철거해도 돌려받는 것이 없다'}${lost}`, `${name} · ${back.length ? `Demolish to get back ${back.map(stackText).join(', ')}` : 'Nothing comes back from demolishing'}${lost}`) };
        if (b.place) {
          b.place = false;
          if (!t) { if (!denyT) { sound.play('deny'); denyT = 0.4; } }
          else if (!b.armed) b.armed = { id: t.id, t: clock.current.played };
          else {
            b.armed = null;
            const r = shelter.demolish(t.id, exp.bag);
            if (!r.ok) { pushFeed(r.reason, 'warn'); sound.play('deny'); }
            else {
              for (const st of r.left) exp.dropHere(p.x, p.z, st, L(`내려놓은 ${ITEMS[st.item].name}`, `Dropped ${ITEMS[st.item].name}`));
              sound.play('build');
              scene.buildFx(t.x, t.z);
              pushFeed(L(`${name}${objectParticle(name)} 철거했다${r.refund.length ? ` · ${r.refund.map(stackText).join(', ')} 돌려받음` : ''}${r.left.length ? ' · 가방이 차서 일부는 발밑에' : ''}`, `Demolished ${name}${r.refund.length ? ` · Got back ${r.refund.map(stackText).join(', ')}` : ''}${r.left.length ? ' · Bag is full, some left at your feet' : ''}`), 'info');
              setBag([...exp.bag]);
              setStanding(shelter.standing().length);
              markDirty();
            }
          }
        }
      } else {
        const x = snap(ax), z = snap(az);
        const key = `${b.kind}:${x}:${z}:${b.rot}:${shelter.version}`;
        // 미리 보기 검사와 실제로 놓을 때의 검사가 같은 것(세워 둔 차 포함)을 보게 한 곳에서 만든다.
        const placeCtx = () => ({ grid, lootables: [...exp.lootables, BED_CLEAR, ...SHELTER_CLEAR], bodies, cars: carGrids.all ?? vehicleGrid(run.current.vehicles) });
        if (key !== b.key || b.t > 0.25) {
          b.key = key; b.t = 0; b.at = { x, z };
          const at = shelter.check(b.kind, x, z, b.rot, placeCtx());
          const lack = missingItems(exp.bag, STRUCTURES[b.kind].cost);
          b.check = !at.ok ? at : lack.length ? { ok: false, reason: lackText(b.kind, lack) } : at;
        }
        scene.setStructureFocus(null);
        scene.setGhost({ kind: b.kind, x, z, rot: b.rot, ok: b.check.ok });
        ui = { kind: b.kind, rot: b.rot, target: null, ok: b.check.ok, reason: b.check.ok ? '' : b.check.reason };
        if (b.place) {
          b.place = false;
          const r = shelter.place(b.kind, x, z, b.rot, exp.bag, placeCtx());
          if (!r.ok) {
            if (!denyT) { pushFeed(r.reason, 'warn'); sound.play('deny'); denyT = 0.6; }
          } else {
            const name = STRUCTURES[b.kind].name;
            clearUnder(r.structure, p);
            sound.play('build');
            scene.buildFx(x, z);
            // 망치질은 소리가 난다(둘레 좀비가 살피러 온다).
            horde.noise.emit('search', x, z);
            pushFeed(L(`${name}${objectParticle(name)} 세웠다${kitOf(b.kind) ? '' : ` · ${costText(STRUCTURES[b.kind].cost)} 씀`}`, `Built ${name}${kitOf(b.kind) ? '' : ` · Used ${costText(STRUCTURES[b.kind].cost)}`}`), 'item');
            setBag([...exp.bag]);
            setStanding(shelter.standing().length);
            noteStageRef.current();
            markDirty();
            b.key = '';
          }
        }
      }
      setBuildUi(u => (u.kind === ui.kind && u.rot === ui.rot && u.ok === ui.ok && u.reason === ui.reason && u.target === ui.target ? u : ui));
    };

    /** 숨이 차서 휘두르지 못했다: 동작도 판정도 없이 숨소리와 스태미나 막대로만 알린다(연타해도 0.4초에 한 번). */
    const onTired = () => {
      if (tiredT > 0) return;
      tiredT = 0.4;
      sound.play('breath');
      haptic(10);
      setTiredKey(k => k + 1);
    };

    /** 피로가 한 단계 나빠졌다(7단계): 알림과 숨소리. */
    const onFatigue = (e: FatigueEvent) => {
      pushFeed(L(`피로 · ${FATIGUE_TEXT[e.level]}`, `Fatigue · ${FATIGUE_TEXT[e.level]}`), e.level >= 3 ? 'danger' : 'warn');
      if (e.level >= 2) sound.play('breath');
    };

    /** 마당의 소리를 듣는 자리(24단계): 쉘터 안에 있으면 그 문 앞으로 친다. 다른 건물 안은 멀어서 들리지 않는다(실내 좌표 그대로). */
    const earOf = (p: { x: number; z: number }) => { const it = run.current.indoors.active; return it?.def.home ? it.def.door.stand : p; };
    /** 남은 습격 무리: 바깥에 있는 것과 쉘터 안까지 들어온 것(24단계). */
    const raidersLeft = () => run.current.horde.alive().filter(z => z.raider).length + run.current.indoors.raiders();

    /**
     * 밤 습격의 사건(7단계): 해 질 녘 징후, 경고(자는 중이면 깬다), 도착(무리가 맵 가장자리에서 출발), 끝(결과 안내).
     */
    /** 보급품 투하(29단계)의 소리와 알림. at은 바깥에서의 플레이어 자리. */
    const onSupply = (e: SupplyEvent, at: { x: number; z: number }, asleep: boolean, indoors: boolean) => {
      const { supply, horde } = run.current, plan = supply.now(clock.current.game)!.plan;
      const dist = Math.hypot(plan.x - at.x, plan.z - at.z), where = L(`${dirName(bearingTo(at.x, at.z, plan.x, plan.z))}쪽 ${Math.round(dist)}m`, `${dirName(bearingTo(at.x, at.z, plan.x, plan.z))} ${Math.round(dist)}m`);
      if (e === 'land') {
        horde.noise.emit('supply', plan.x, plan.z);
        if (!asleep && dist < 90) sound.play(dist < 30 && !indoors ? 'crateLand' : 'crateLandFar', { pan: panOf(plan.x, plan.z, at) });
        pushFeed(L(`보급 상자가 떨어졌다 · ${where} · 감염자가 모인다`, `Supply crate landed · ${where} · Infected are gathering`), 'warn');
      } else if (asleep) return;
      else if (e === 'plane') {
        // 플레이어 위를 지나 떨어질 곳으로 간다: 그림자가 가는 쪽이 길잡이가 된다.
        if (dist > 8) supply.dir = Math.atan2(plan.x - at.x, plan.z - at.z);
        sound.play('plane');
        pushFeed(L('비행기 소리가 다가온다', 'A plane is approaching'), 'info');
      } else {
        if (dist < 60 && !indoors) sound.play('chute', { pan: panOf(plan.x, plan.z, at) });
        showToastRef.current(L('보급품 투하', 'Supply drop'), L(`${where} · 지도에 표시했다`, `${where} · Marked on the map`));
      }
    };
    /** 구조 신호(37단계)의 소리와 알림. 무리와 헬기는 플레이어가 바깥에 있을 때만 온다. */
    const onRescue = (e: RescueEvent, p: Player) => {
      const { horde } = run.current, { radio, pad } = RESCUE;
      switch (e.type) {
        case 'wave': {
          hev.length = 0;
          const kinds = crowdKinds(p.level, e.kinds), made = horde.rush(kinds, waveSpots(e.n, kinds.length), radio, p.x, p.z, hev);
          hev.forEach(onHorde);
          horde.noise.emit('rescue', radio.x, radio.z);
          if (made) { sound.play('groanFar'); pushFeed(L(`신호를 듣고 ${made}마리가 몰려온다`, `${made} heard the signal and are coming`), 'danger'); }
          return;
        }
        case 'half': sound.play('radio'); pushFeed(L('무전 · "헬기가 떴다. 조금만 더 버텨라"', 'Radio · "Helicopter is up. Hold on a little longer"'), 'info'); break;
        case 'inbound': sound.play('radio'); showToastRef.current(L('헬기가 다가온다', 'Helicopter inbound'), L('통신탑 북쪽 길의 초록 연막에 내린다', 'Lands at the green smoke on the road north of the radio tower')); break;
        case 'landed':
          // 내려앉을 자리에 세워 둔 차는 비켜난다(보급 상자와 같다).
          makeRoom(run.current.vehicles, HELI_SOLID, grid, world.half);
          sound.play('crateLandFar', { pan: panOf(pad.x, pad.z) });
          setAlert({ id: Date.now(), text: L('헬기가 내렸다', 'Helicopter has landed'), sub: L('초록 연막으로 가서 탄다 · 헬기는 기다린다', 'Go to the green smoke and board · The helicopter waits'), tone: 'calm' });
          break;
        case 'weak': sound.play('deny'); pushFeed(L('신호가 약해진다 · 통신탑 둘레의 바깥으로 돌아가자', 'Signal is fading · Get back outside near the radio tower'), 'danger'); return;
        case 'lost': sound.play('deny'); setAlert({ id: Date.now(), text: L('신호가 끊겼다', 'Signal lost'), sub: L('무전기로 돌아가 다시 부르자 · 재료는 들지 않는다', 'Go back to the radio and call again · No materials needed'), tone: 'danger' }); break;
      }
      markDirty();
    };
    const onRaid = (e: RaidEvent, p: Player) => {
      const { horde, raids } = run.current;
      switch (e.type) {
        case 'forecast':
          if (e.coming) pushFeed(L('해가 진다 · 오늘 밤 쉘터 쪽이 수상하다. 방어를 살피자', 'Sun is setting · Something stirs near the shelter tonight. Check your defenses'), 'warn');
          else if (run.current.shelter.standing().length) pushFeed(L('해가 진다 · 오늘 밤은 조용할 것 같다', 'Sun is setting · Tonight looks quiet'), 'info');
          else pushFeed(L('해가 진다 · 밤에는 좀비가 더 예민하다', 'Sun is setting · Zombies are more alert at night'), 'info');
          break;
        case 'warn':
          sound.play('alarm');
          haptic([40, 60, 40]);
          setAlert({ id: Date.now(), text: L('습격 경고', 'Raid warning'), sub: L(`무리가 쉘터로 다가온다 · ${timeText(e.at)} 도착`, `A horde is closing on the shelter · Arrives ${timeText(e.at)}`), tone: 'danger' });
          pushFeed(L(`습격 경고 · ${timeText(e.at)}쯤 무리가 온다`, `Raid warning · A horde arrives around ${timeText(e.at)}`), 'danger');
          if (raidMixText(raids.plan.night)) pushFeed(raidMixText(raids.plan.night), 'warn');
          if (run.current.shelter.guardLack()) pushFeed(run.current.shelter.guardLack(), 'warn');
          if (p.asleep) wakeRef.current('raid');
          markDirty();
          break;
        case 'arrive': {
          hev.length = 0;
          // 건물 안이면 바깥에서의 자리는 그 건물 문 앞이다(9단계).
          const at = run.current.indoors.active?.def.door.stand ?? p;
          const made = horde.raid(SHELTER_CENTER, crowdSize(p.level, e.size), at.x, at.z, hev, raidKinds(raids.plan.night));
          hev.forEach(onHorde);
          raids.plan.spawned = raidersLeft();
          sound.play('alarm');
          pushFeed(made.length ? L(`습격 · ${made.length}마리가 쉘터로 몰려온다`, `Raid · ${made.length} are rushing the shelter`) : L('습격 · 남아 있던 무리가 쉘터로 몰려온다', 'Raid · The remaining horde is rushing the shelter'), 'danger');
          if (run.current.indoors.active?.def.home) pushFeed(L('집 안도 안전하지 않다 · 현관문과 남쪽·동쪽 창을 지키자', 'The house is not safe either · Guard the front door and the south and east windows'), 'warn');
          markDirty();
          break;
        }
        case 'cancel':
          pushFeed(L('지킬 것이 없어 무리가 다른 곳으로 갔다', 'Nothing to defend, so the horde moved on'), 'info');
          break;
        case 'end': {
          const r = e.result;
          // 맵에 좀비가 꽉 차서 무리가 하나도 생기지 못했다: 조용히 끝낸다.
          if (!r.spawned) { pushFeed(L('습격 무리가 다른 곳으로 흩어졌다', 'The raid horde scattered elsewhere'), 'info'); markDirty(); break; }
          const at = run.current.indoors.active?.def.door.stand ?? p;
          const gone = r.left ? horde.retreat(at.x, at.z) + run.current.indoors.retreat() : 0;
          const stats = L(`습격 무리 ${r.kills}마리 쓰러뜨림 · 무너진 구조물 ${r.broken}개`, `Raiders killed ${r.kills} · Structures lost ${r.broken}`);
          setAlert({ id: Date.now(), text: r.held ? L('습격을 막아냈다', 'Raid held off') : L('해가 떴다 · 습격이 끝났다', 'Sunrise · The raid is over'), sub: r.held ? stats : L(`${stats} · 남은 ${r.left}마리는 물러간다`, `${stats} · The remaining ${r.left} fall back`), tone: 'calm' });
          pushFeed(r.held ? L(`습격을 막아냈다 · ${stats}`, `Raid held off · ${stats}`) : L(`해가 떴다 · 남은 무리가 물러간다${gone ? ` (${gone}마리는 사라졌다)` : ''}`, `Sunrise · The remaining horde falls back${gone ? ` (${gone} vanished)` : ''}`), r.held ? 'kill' : 'info');
          markDirty();
          break;
        }
      }
    };

    /** 허기·갈증이 한 단계 나빠졌다: 알림(10 이하·0은 붉게)과 낮은 소리. */
    const onNeed = (e: NeedEvent) => {
      pushFeed(`${NEED_LABEL[e.need]} · ${NEED_TEXT[e.need][e.level]}`, e.level >= 3 ? 'danger' : 'warn');
      if (e.level >= 2) sound.play('need');
    };

    /** 좀비 소리: 가까우면 크게, 멀면 작게, 아주 멀면 내지 않는다. 화면에서 그 좀비가 있는 쪽에서 들린다(33단계). */
    const zombieSound = (z: Zombie, near: DeadZoneSound, far: DeadZoneSound | null) => {
      const p = player.current, d = Math.hypot(z.x - p.x, z.z - p.z);
      // 방호복 감염자(10단계)는 방독면 너머로 낮고 탁하게 운다. 부푼 감염자는 더 낮게, 비명 감염자는 높게.
      const rate = z.kind === 'runner' ? 1.15 : z.kind === 'screamer' ? 1.35 + (z.id % 3) * 0.04 : z.kind === 'armored' ? 0.7 + (z.id % 3) * 0.03
        : z.kind === 'brute' ? 0.5 : z.kind === 'bloater' ? 0.62 + (z.id % 3) * 0.03 : 0.9 + (z.id % 5) * 0.05;
      const pan = panOf(z.x, z.z);
      if (d <= HEAR_NEAR) sound.play(near, { rate, pan, gain: distanceGain(d, 4, HEAR_NEAR, 0.6) });
      else if (far && d <= HEAR_FAR) sound.play(far, { rate, pan, gain: distanceGain(d, HEAR_NEAR, HEAR_FAR, 0.5) });
    };

    const mount = { can: (i: ItemId) => canMount(run.current.eq, i), put: (i: ItemId) => autoAttach(run.current.eq, i) };
    const onEvent = (ev: SearchEvent, quiet = false) => {
      const exp = run.current.exp;
      if (ev.type === 'cancelled') return;
      markDirty();
      if (!ev.loot.drop) scene.setLoot(ev.loot.id, exp.status(ev.loot.id));
      if (ev.type === 'read') { setNote(ev.loot.note ?? null); setPanel('note'); return; }
      // 27단계: 상자에서 나온 것은 발밑에 놓인다. 고른 것만 F로 줍는다.
      if (ev.type === 'opened') {
        if (ev.unlocked) pushFeed(L(`${ev.loot.name}의 자물쇠를 열었다`, `Unlocked ${ev.loot.name}`), 'info');
        pushFeed(ev.items.length ? `${ev.loot.name} · ${ev.items.map(stackText).join(', ')}` : L(`${ev.loot.name}: 쓸 만한 것이 없다`, `${ev.loot.name}: Nothing useful`), 'info');
        sound.play('doorOpen');
        setSearched(exp.searched());
        const rec = recordsRef.current;
        const unlocked = [...rec.reportProgress('searched', exp.searched()), ...(ev.unlocked ? rec.reportProgress('unlocked', 1) : [])];
        if (unlocked.length) showToastRef.current(L('업적 달성', 'Achievement unlocked'), unlocked.map(u => u.title).join(' · '));
        return;
      }
      // 든 총에 맞는 부착물은 줍는 대로 달렸다(30단계).
      if (ev.mounted.length) {
        const eq = run.current.eq, gun = gunOf(eq)!.name;
        if (ev.mounted.some(i => PARTS[itemInfo(i).part!].slot === 'magazine')) cancelReload(run.current.arm);
        scene.dress(eq);
        setEquipment({ ...eq, wear: { ...eq.wear } });
        sound.play('equip');
        for (const i of ev.mounted) pushFeed(L(`${gun}에 ${ITEMS[i].name}${objectParticle(ITEMS[i].name)} 달았다`, `Fitted ${ITEMS[i].name} to ${gun}`), 'info');
      }
      for (const s of ev.added) {
        pushFeed(`+ ${stackText(s)}`, 'item');
        // 새 무기는 빈 퀵슬롯에 올린다(8단계).
        const qi = autoQuick(run.current.quick, s.item);
        if (itemInfo(s.item).torch) pushFeed(qi >= 0 ? L(`손전등 → 퀵슬롯 ${qi + 1} · ${coarseRef.current ? '칸을 눌러' : `${qi + 1}이나 L 키로`} 켜고 끈다`, `Flashlight → Quick slot ${qi + 1} · ${coarseRef.current ? 'Tap the slot' : `Press ${qi + 1} or L`} to toggle`) : L(`손전등은 ${coarseRef.current ? '가방에서' : 'L 키로'} 켜고 끈다`, `Toggle the flashlight ${coarseRef.current ? 'from the bag' : 'with L'}`), 'info');
        else if (qi >= 0) pushFeed(L(`${ITEMS[s.item].name} → 퀵슬롯 ${qi + 1} · ${coarseRef.current ? '칸을 눌러' : `${qi + 1} 키로`} 꺼내 든다`, `${ITEMS[s.item].name} → Quick slot ${qi + 1} · ${coarseRef.current ? 'Tap the slot' : `Press ${qi + 1}`} to draw`), 'info');
      }
      if (ev.added.length && !quiet) sound.play('pickup');
      if (ev.left.length) {
        // 조사는 마지막 물건 이름에 맞춘다(개수 '×2'가 붙으면 숫자 끝이라 '을(를)'이 되므로 이름으로 본다).
        const lastName = ITEMS[ev.left[ev.left.length - 1].item].name;
        pushFeed(L(`가방이 가득 찼다 · ${ev.left.map(stackText).join(', ')}${objectParticle(lastName)} 두고 왔다`, `Bag is full · Left ${ev.left.map(stackText).join(', ')} behind`), 'warn');
      }
      setBag([...exp.bag]);
    };
    pickedRef.current = onEvent;

    /** 좀비 무리에서 온 사건: 소리·효과·알림·업적. */
    /** 쓰러뜨렸다: 세고, 핏자국·소식·업적(내가 때린 것도, 가시에 찔린 것도 같다). */
    const onDown = (z: Zombie, by: Kill['by']) => {
      markDirty();
      // 밤 습격 중에 쓰러뜨린 습격 무리는 결과에 센다(7단계).
      if (z.raider && run.current.raids.active) run.current.raids.plan.kills++;
      scene.corpseFx(z.x, z.z, z.id);
      setKillFeed(list => [...list.slice(1 - KILL_MAX), { id: ++killId.current, by, name: nameOf(z) }]);
      const n = run.current.horde.kills;
      setKills(n);
      const unlocked = recordsRef.current.reportProgress('kills', n);
      if (unlocked.length) showToastRef.current(L('업적 달성', 'Achievement unlocked'), unlocked.map(u => u.title).join(' · '));
    };
    /** 자동 포탑(40단계)이 쏘았거나 탄이 떨어졌다. */
    const guards = new Guards(), guardEv: GuardEvent[] = [];
    const onGuard = (e: GuardEvent) => {
      const ear = earOf(player.current), d = Math.hypot(e.x - ear.x, e.z - ear.z);
      if (e.type === 'empty') { markDirty(); if (d <= TURRET_HEAR) { pushFeed(L('자동 포탑의 탄이 떨어졌다', 'The turret is out of ammo'), 'danger'); sound.play('dryFire', { pan: panOf(e.x, e.z, ear) }); } return; }
      scene.turretFx(e.x, e.z, e.dir, e.len);
      if (d <= TURRET_HEAR) sound.play('turret', { rate: 0.95 + Math.random() * 0.1, pan: panOf(e.x, e.z, ear), gain: distanceGain(d, 3, TURRET_HEAR, 0.12) });
    };
    /** 우두머리(36단계)를 처음 마주쳤다: 이름과 요령을 한 번 알린다. */
    const metBosses = new Set<BossId>();
    const meetBoss = (id: BossId) => {
      if (metBosses.has(id)) return;
      metBosses.add(id);
      const b = bossDef(id);
      showToastRef.current(b.name, b.tip);
    };
    const onBoss = (z: Zombie, what: Extract<HordeEvent, { type: 'boss' }>['what']) => {
      const d = Math.hypot(z.x - player.current.x, z.z - player.current.z), pan = panOf(z.x, z.z), near = Math.max(0, 1 - d / 26);
      const def = bossDef(z.boss!.id);
      if (what === 'wind') { meetBoss(def.id); zombieSound(z, 'lunge', 'groanFar'); }
      else if (what === 'charge') { zombieSound(z, 'groan', 'groanFar'); scene.shake(0.1 * near); }
      else if (what === 'slam') { sound.play('crateLand', { pan, gain: 0.4 + 0.6 * near }); scene.slamFx(z.x, z.z); scene.shake(0.42 * near); haptic(near > 0.5 ? 30 : 0); }
      else if (what === 'crash') { sound.play('crashHeavy', { pan, gain: 0.4 + 0.6 * near, rate: 0.8 }); scene.slamFx(z.x, z.z); scene.shake(0.35 * near); pushFeed(L(`${def.name}${subjectParticle(def.name)} 부딪혀 비틀거린다 · 지금이 빈틈이다`, `${def.name} crashes and staggers · Now is your opening`), 'info'); }
      else if (what === 'call') { sound.play('shriek', { pan, rate: 0.55, gain: 0.5 + 0.5 * near }); scene.shake(0.2 * near); pushFeed(L(`${def.name}${subjectParticle(def.name)} 무리를 불렀다`, `${def.name} called a horde`), 'danger'); }
      else {
        const left = BOSSES.length - run.current.horde.bossesDown.size;
        sound.play('collapse', { pan }); scene.shake(0.5);
        showToastRef.current(L(`${def.name}${objectParticle(def.name)} 쓰러뜨렸다`, `${def.name} is down`), left ? L(`${region(def.region).name}에 감염자가 줄었다 · 남은 우두머리 ${left}`, `Fewer infected in ${region(def.region).name} · Bosses left ${left}`) : L('우두머리를 모두 쓰러뜨렸다 · 북부 통신탑에서 구조를 부를 수 있다', 'All bosses are down · Call rescue at the northern radio tower'));
        requestSaveRef.current();
      }
    };
    /** 생존자가 맞았다: (fromX, fromZ)는 때린 것이나 터진 자리. */
    const onHurt = (fromX: number, fromZ: number, killed: boolean, burn = false) => {
      const p = player.current;
      sound.play(killed ? 'death' : 'hurt');
      haptic(killed ? [60, 40, 120] : 45);
      // 불에 데는 것은 이어지므로 화면을 흔들거나 멈추지 않는다.
      if (killed || !burn) scene.shake(killed ? 0.5 : 0.4);
      if (!burn) scene.hitFx(p.x, p.z, Math.atan2(p.x - fromX, p.z - fromZ));
      // 맞은 순간 세상을 아주 잠깐 멈춰(때릴 때와 같은 히트 스톱) 맞은 무게가 느껴지게 한다.
      if (!burn) hitStop = Math.max(hitStop, COMBAT.hitStop);
      const side = hurtSide(fromX - p.x, fromZ - p.z, CAMERA.yaw);
      setHurt(h => ({ key: h.key + 1, side }));
      // 맞으면 뒤지던 손을 놓고, 먹거나 감던 것도 그만둔다(아래 tickUse가 본다).
      hurtNow = true;
      const dropped = run.current.exp.cancel();
      if (dropped) pushFeed(L(`${dropped.name}: 손을 놓쳤다`, `${dropped.name}: Lost your grip`), 'warn');
      // 건설 중에 맞으면 건설 모드를 닫는다(곧바로 맞서 싸울 수 있게).
      if (build.current.on) { toggleBuildRef.current(false); pushFeed(L('공격받아 건설을 멈췄다', 'Attacked, building stopped'), 'warn'); }
      // 자다가 맞으면 깬다(7단계).
      if (p.asleep) wakeRef.current('hit');
      if (killed) clock.current.death = COMBAT.deathDelay;
    };
    /** 던진 것(39단계)에서 온 사건: 소리·그림·흔들림, 무리가 다친 것, 내가 다친 것. */
    const throwEv: ThrowEvent[] = [];
    let crackleT = 0;
    const onThrow = (t: ThrowEvent) => {
      const p = player.current;
      if (t.type === 'horde') {
        const e = t.e;
        if (e.type !== 'zombieHit' && e.type !== 'scorched') { onHorde(e); return; }
        const d = Math.hypot(e.z.x - p.x, e.z.z - p.z), pan = panOf(e.z.x, e.z.z);
        if (e.type === 'zombieHit') scene.hitFx(e.z.x, e.z.z, e.z.hitDir, e.killed);
        if (e.killed && d <= HEAR_NEAR) sound.play('kill', { pan, gain: distanceGain(d, 4, HEAR_NEAR, 0.6) });
        if (e.killed) onDown(e.z, t.item);
        return;
      }
      if (t.type === 'self') { onHurt(t.x, t.z, t.killed, t.item === 'molotov'); return; }
      // 건물 안에서 난 큰 소리는 문밖으로 샌다(총과 같다).
      const home = run.current.indoors.active;
      if (home && (t.type === 'explode' || t.type === 'ring'))
        run.current.horde.noise.emit(t.type === 'explode' ? 'blast' : 'lure', home.def.door.stand.x, home.def.door.stand.z, home.def.leak * INDOOR.leak);
      const d = Math.hypot(t.x - p.x, t.z - p.z), near = Math.max(0, 1 - d / 26), pan = panOf(t.x, t.z);
      if (t.type === 'explode') {
        scene.explodeFx(t.x, t.z);
        sound.play('explode', { pan: pan * 0.6, gain: 0.45 + 0.55 * near, rate: 0.95 + Math.random() * 0.1 });
        scene.shake(0.15 + 0.45 * near);
        hitStop = Math.max(hitStop, 0.05 * near);
        haptic(near > 0.3 ? [50, 30, 70] : 25);
      } else if (t.type === 'land') sound.play(t.item === 'molotov' ? 'glass' : 'clink', { pan, gain: 0.35 + 0.65 * near });
      else if (t.type === 'ignite') { scene.shatterFx(t.x, t.z); sound.play('ignite', { pan, gain: 0.4 + 0.6 * near }); crackleT = 0.5; }
      else if (t.type === 'ring') sound.play('lure', { pan, gain: 0.25 + 0.75 * near });
    };
    /**
     * 던지려고 겨누는 한 프레임: 떨어질 자리를 보이고, 누르면 던진다. 자리는 휴대폰에서 끈 방향과 정도, 마우스 자리, 둘 다 없으면
     * 가장 가까운 좀비 쪽. 하나 던지면 들던 무기로 돌아간다.
     */
    const throwFrame = (p: Player, aim: { x: number; z: number } | null, ready: boolean): { x: number; z: number } | null => {
      const r = run.current, t = toss.current, item = t.item!, inside = r.indoors.active, horde = inside ? inside.horde : r.horde, seeNav = inside ? inside.nav : nav;
      const far = t.release === 'tap' ? null : t.release ?? t.aim, reach = THROWS[item].range;
      const target = far ? { x: p.x + Math.sin(far.dir) * far.far * reach, z: p.z + Math.cos(far.dir) * far.far * reach } : aim;
      const to = target ? landing(p, target, item, seeNav) : autoLanding(p, item, horde.alive(), seeNav), near = tooClose(item, p, to), dir = Math.atan2(to.x - p.x, to.z - p.z), lift = 1.6 + p.perch;
      scene.setThrowAim({ item, from: p, to, lift, danger: near });
      if (!attackPress.current) return to;
      attackPress.current = false;
      t.release = null;
      if (!ready) return to;
      // 겨누지 않았는데 둘레가 좁아 내 곁에 떨어지면 던지지 않는다.
      if (!target && near) { pushFeed(L('여기서는 너무 가깝다 · 트인 쪽을 겨누고 던지자', 'Too close here · Aim at open ground and throw'), 'warn'); sound.play('deny'); return to; }
      const slot = r.exp.bag.findIndex(s => s?.item === item);
      if (slot < 0 || !takeFromSlot(r.exp.bag, slot, 1)) { readyTossRef.current(null); return null; }
      throws.current.toss(item, p, to, lift);
      p.facing = dir;
      p.firing = 0.35;
      r.exp.cancel();
      r.repair = null;
      sound.play('toss');
      t.since = 0;
      readyTossRef.current(null);
      setBag([...r.exp.bag]);
      markDirty();
      return null;
    };
    /** 깡통 줄마다 소식을 마지막으로 띄운 때(무리가 한꺼번에 넘어도 줄줄이 뜨지 않게, 다른 쪽 줄은 막지 않게). */
    const cansAt = new Map<string, number>();
    const onHorde = (e: HordeEvent) => {
      const { exp } = run.current, p = player.current;
      switch (e.type) {
        case 'removed': scene.clearCorpse(e.z.id); break;
        case 'spotted':
          if (e.z.boss) meetBoss(e.z.boss.id);
          zombieSound(e.z, e.z.kind === 'runner' ? 'shriek' : 'groan', e.z.kind === 'runner' ? 'shriekFar' : 'groanFar'); break;
        case 'zombieSwing': zombieSound(e.z, 'lunge', null); break;
        case 'scream': {
          // 비명 감염자: 멀리서도 들리고(둘레 좀비가 몰려온다), 처음 보는 것이면 알린다.
          zombieSound(e.z, 'shriek', 'shriekFar');
          scene.shake(0.08);
          if (screamT <= 0) { pushFeed(L('비명 감염자가 비명을 질렀다 · 둘레 좀비가 몰려온다', 'A screaming infected shrieked · Nearby zombies are coming'), 'danger'); screamT = 10; }
          break;
        }
        case 'zombieMiss': zombieSound(e.z, 'whiff', null); break;
        case 'boss': onBoss(e.z, e.what); break;
        case 'playerHit': {
          onHurt(e.z.x, e.z.z, e.killed);
          break;
        }
        case 'zombieHit': {
          // 방호복은 단단한 판을 때린 소리가 난다(쓰러질 때는 같다).
          sound.play(e.killed ? hitSound.kill : e.z.kind === 'armored' ? 'hitArmor' : hitSound.hit, { rate: 0.92 + Math.random() * 0.16 });
          scene.hitFx(e.z.x, e.z.z, e.z.hitDir, e.killed);
          if (shooting) {
            // 총은 쏠 때 이미 흔들렸다. 쓰러뜨린 한 발만 짧게 멈춰, 맞은 것과 쓰러뜨린 것이 손에 다르게 온다(35단계).
            // 차로 칠 때도 여기로 온다: 차는 멈칫하지 않고, 흔들림은 ramShake가 맡는다.
            if (e.killed && !run.current.driving) { scene.shake(GUN_KILL.shake); hitStop = Math.max(hitStop, GUN_KILL.stop); }
            haptic(e.killed ? GUN_KILL.buzz : 15);
          }
          else {
            // 무거운 무기일수록 더 멈추고 더 흔들린다(feel.ts).
            const f = hitFeel(hitWith, e.killed);
            scene.shake(f.shake);
            hitStop = Math.max(hitStop, f.stop);
            haptic(f.buzz);
          }
          if (e.killed) onDown(e.z, run.current.driving ? 'car' : shooting ? run.current.eq.weapon ?? 'fists' : hitWith);
          break;
        }
        // 39단계: 불에 덴 것과 던진 것에 맞은 것은 onThrow가 다룬다.
        case 'scorched': break;
        case 'gunned': {
          // 40단계: 자동 포탑에 맞았다. 총소리는 onGuard가 낸다.
          scene.hitFx(e.z.x, e.z.z, e.z.hitDir, e.killed);
          if (e.killed) onDown(e.z, 'turret');
          break;
        }
        case 'pricked': {
          // 17단계: 가시 바리케이드에 찔렸다. 내가 때린 것이 아니라 화면을 흔들거나 멈추지 않는다.
          if (run.current.shelter.get(e.id)?.kind === 'shockWall') {
            // 40단계: 전기 울타리에 감전됐다.
            const ear = earOf(p), d = Math.hypot(e.z.x - ear.x, e.z.z - ear.z);
            scene.shockFx(e.z.x, e.z.z, e.z.hitDir + Math.PI);
            if (d <= HEAR_FAR) sound.play('shock', { rate: 0.9 + Math.random() * 0.2, pan: panOf(e.z.x, e.z.z, ear), gain: distanceGain(d, 4, HEAR_FAR, 0.4) });
            if (e.killed) onDown(e.z, 'shock');
            break;
          }
          scene.hitFx(e.z.x, e.z.z, e.z.hitDir, e.killed);
          if (Math.hypot(e.z.x - p.x, e.z.z - p.z) <= HEAR_NEAR) sound.play(e.killed ? 'kill' : 'hit', { rate: 1.1 + Math.random() * 0.15, pan: panOf(e.z.x, e.z.z) });
          if (e.killed) onDown(e.z, 'spike');
          break;
        }
        case 'tripped': {
          // 17단계: 깡통 경보 줄. 들리는 거리면 어느 쪽인지 알리고, 자던 중이면 깬다.
          const ear = earOf(p), d = Math.hypot(e.x - ear.x, e.zz - ear.z);
          markDirty();
          if (e.destroyed) setStanding(run.current.shelter.standing().length);
          if (d > HEAR_CANS) break;
          sound.play(d <= HEAR_FAR ? 'cans' : 'cansFar', { rate: 0.94 + Math.random() * 0.12, pan: panOf(e.x, e.zz, ear) });
          if (Math.abs(clock.current.played - (cansAt.get(e.id) ?? -99)) > 5 || e.destroyed) {
            cansAt.set(e.id, clock.current.played);
            pushFeed(L(`${shelterSide(e.x, e.zz)} 깡통 줄이 울렸다${e.destroyed ? ' · 줄이 끊어졌다' : ''}`, `Can line rang on the ${shelterSide(e.x, e.zz)} side${e.destroyed ? ' · The line snapped' : ''}`), 'danger');
          }
          if (p.asleep) wakeRef.current('cans');
          break;
        }
        case 'drop': {
          exp.spill(e.x, e.zz, e.items);
          markDirty();
          break;
        }
        case 'vehicleHit': {
          // 11단계: 탄 차를 두드린다. 차가 다 부서지면 깨진 창 너머로 손이 들어온다(절반의 피해).
          const v = run.current.driving;
          if (!v) break;
          v.dur = Math.max(0, v.dur - e.damage * VEHICLE.clawMul * specOf(v).claw);
          if (wrecked(v)) v.dur = 0;
          v.bump = Math.max(v.bump, 0.45);
          if (p.asleep) wakeRef.current('knock');
          sound.play('carHit', { rate: 0.85 + Math.random() * 0.3 });
          markDirty();
          if (clawT <= 0) { const n = nameOf(e.z); pushFeed(L(`${n}${subjectParticle(n)} 차를 두드린다 · 내구도 ${Math.round((v.dur / specOf(v).maxDur) * 100)}%`, `${n} is pounding the car · Durability ${Math.round((v.dur / specOf(v).maxDur) * 100)}%`), 'warn'); clawT = 8; }
          if (wrecked(v)) {
            v.glass = true;
            // 창 철망(19단계)은 뜯겨도 손이 덜 들어온다. 아주 막지는 않는다(부서진 차가 안전한 방이 되지 않게).
            const dmg = e.damage * 0.5 * specOf(v).claw;
            if (hurtPlayer(p, dmg, e.z.x, e.z.z, nameOf(e.z))) onHorde({ type: 'playerHit', z: e.z, damage: dmg, killed: p.dead });
          }
          break;
        }
        case 'structureHit': {
          // 9단계: 건물 안의 닫힌 문을 좀비가 두드린다. 다 상하면 부서져 늘 열린다.
          if (e.id.startsWith(DOOR_PREFIX)) {
            const it = run.current.indoors.active, d = it?.doorById(e.id);
            if (!it || !d) break;
            markDirty();
            scene.structureHitFx(e.id, e.x, e.zz, Math.atan2(e.x - e.z.x, e.zz - e.z.z), e.destroyed);
            const dist = Math.hypot(e.x - p.x, e.zz - p.z);
            if (e.destroyed) {
              sound.play(d.def.glass ? 'glass' : 'collapse', { pan: panOf(e.x, e.zz) });
              pushFeed(L(`${d.def.name}${subjectParticle(d.def.name)} 부서졌다`, `${d.def.name} broke`), 'danger');
            } else if (dist <= HEAR_NEAR) sound.play('bash', { rate: 0.9 + Math.random() * 0.2, pan: panOf(e.x, e.zz) });
            break;
          }
          // 좀비가 구조물을 쳤다(6단계): 나뭇조각, 소리(가까우면 크게), 처음 맞을 때와 무너질 때 알림.
          const s = run.current.shelter.get(e.id);
          if (!s) break;
          const name = STRUCTURES[s.kind].name, ear = earOf(p), d = Math.hypot(e.x - ear.x, e.zz - ear.z);
          markDirty();
          scene.structureHitFx(e.id, e.x, e.zz, Math.atan2(e.x - e.z.x, e.zz - e.z.z), e.destroyed);
          if (e.destroyed) {
            if (run.current.raids.active) run.current.raids.plan.broken++;
            sound.play('collapse', { pan: panOf(e.x, e.zz, ear) });
            if (d < 12) scene.shake(0.15);
            pushFeed(L(`${name}${subjectParticle(name)} 무너졌다 · 잔해에서 다시 지을 수 있다`, `${name} collapsed · Can be rebuilt from the rubble`), 'danger');
            setStanding(run.current.shelter.standing().length);
            // 올라서 있던 감시탑이 무너지면 떨어진다.
            if (s.kind === 'watchtower' && p.perch && Math.hypot(p.x - s.x, p.z - s.z) < 0.5) descendRef.current(true);
          } else {
            if (d <= HEAR_NEAR) sound.play('bash', { rate: 0.9 + Math.random() * 0.2, pan: panOf(e.x, e.zz, ear) });
            else if (d <= HEAR_FAR) sound.play('bashFar', { pan: panOf(e.x, e.zz, ear) });
            if (warnedFor !== run.current.shelter) { warnedAt.clear(); warnedFor = run.current.shelter; }
            const last = warnedAt.get(e.id) ?? -99;
            if (clock.current.played - last > 12) pushFeed(L(`${name}${subjectParticle(name)} 공격받고 있다`, `${name} is under attack`), 'warn');
            warnedAt.set(e.id, clock.current.played);
          }
          break;
        }
      }
    };

    /** 건물 안의 사건(9단계): 따라 들어온 좀비, 출입문을 두드리는 소리, 출입문이 부서졌다. */
    /** 쉘터의 문·창에서 튀는 나뭇조각(24단계): 어디가 뜯기는지 보인다. */
    const gapFx = (d: DoorRuntime, broken: boolean) => {
      const it = run.current.indoors.active;
      if (it) scene.structureHitFx(d.def.id, it.def.ox + d.def.x, it.def.oz + d.def.z, d.def.axis === 'x' ? (d.def.z > 0 ? Math.PI : 0) : (d.def.x > 0 ? -Math.PI / 2 : Math.PI / 2), broken);
    };
    const onIndoor = (e: IndoorEvent) => {
      switch (e.type) {
        case 'followed':
          zombieSound(e.z, e.z.kind === 'runner' ? 'shriek' : 'groan', null);
          pushFeed(L('따라오던 놈이 문으로 들어왔다', 'One that followed you came in through the door'), 'danger');
          markDirty();
          break;
        case 'breached':
          zombieSound(e.z, e.z.kind === 'runner' ? 'shriek' : 'groan', null);
          // 여럿이 잇달아 들어와도 알림이 화면을 덮지 않게 잠시 묶는다.
          if (breachT <= 0) { pushFeed(L(`습격 무리가 ${e.gap.door.def.name}으로 들어온다`, `Raiders are coming in through: ${e.gap.door.def.name}`), 'danger'); breachT = 6; }
          markDirty();
          break;
        case 'bang':
          sound.play('bash', { rate: 0.85 + Math.random() * 0.2 });
          if (bangT <= 0) { pushFeed(L(`무언가 ${e.door.def.name}${objectParticle(e.door.def.name)} 두드린다`, `Something is pounding on: ${e.door.def.name}`), 'warn'); bangT = 10; }
          if (e.gap) gapFx(e.door, false);
          if (player.current.asleep) wakeRef.current('door');
          break;
        case 'doorBroken':
          sound.play(e.door.def.glass ? 'glass' : 'collapse');
          pushFeed(L(`${e.door.def.name}${subjectParticle(e.door.def.name)} 부서졌다 · 놈들이 들어온다`, `${e.door.def.name} broke · They are coming in`), 'danger');
          if (e.gap) gapFx(e.door, true);
          if (player.current.asleep) wakeRef.current('door');
          markDirty();
          break;
      }
    };

    /**
     * 든 무기가 다 닳아 부서졌다(8단계): 알리고, 맨주먹으로 돌아간다. 총이면 탄창에 남은 탄은 가방으로(넘치면 발밑에).
     * 퀵슬롯은 다음 계기판 갱신 때 비워진다(남은 것이 없으면).
     */
    const onBreak = (item: ItemId, wear: Wear) => {
      const r = run.current, p = player.current, name = ITEMS[item].name, g = itemInfo(item).equip?.gun;
      sound.play('breakWeapon');
      haptic([20, 30, 20]);
      // 받아 둔 다음 휘두르기는 맨주먹으로 넘긴다(부러진 무기로 한 번 더 맞히지 않게).
      if (p.swing?.queued) { p.swing.queued = false; attackPress.current = true; }
      pushFeed(L(`${name}${subjectParticle(name)} ${g ? '망가졌다' : '부러졌다'} · 맨주먹으로 싸운다`, `${name} broke · Fighting bare-handed`), 'danger');
      // 탄창에 남은 탄과 단 부착물은 돌려받는다.
      const back: Stack[] = [...(g && wear.mag ? [{ item: GUNS[g].ammo, n: wear.mag }] : []), ...partsOf(wear).map(item => ({ item, n: 1 }))];
      if (back.length) {
        const { left } = addToBag(r.exp.bag, back);
        for (const st of left) r.exp.dropHere(p.x, p.z, st, L(`내려놓은 ${ITEMS[st.item].name}`, `Dropped ${ITEMS[st.item].name}`));
      }
      r.arm = newFirearm();
      r.draw = 1;
      scene.dress(r.eq);
      setEquipment({ ...r.eq, wear: { ...r.eq.wear } });
      setBag([...r.exp.bag]);
      markDirty();
    };

    /**
     * 총을 든 한 프레임(8단계): 재장전을 진행하고(끝나면 가방에서 탄을 옮긴다), 방아쇠를 본다. 한 번 쏘는 총은 새로
     * 누를 때만, 소총은 누르고 있는 동안 이어 쏜다. 빈 탄창이면 찰칵 하고 탄이 있으면 곧바로 재장전한다.
     * 쏠 방향은 휴대폰에서 끌어 정한 쪽, 마우스 조준점, 둘 다 없으면 사거리 안에서 보이는 가장 가까운 좀비 쪽.
     */
    const gunFrame = (p: Player, gun: GunSpec, aim: { x: number; z: number } | null, dt: number, ready: boolean) => {
      const r = run.current, { exp, eq, arm } = r;
      // 건물 안이면 그 건물의 무리를 쏜다(9단계).
      const inside = r.indoors.active, horde = inside ? inside.horde : r.horde, seeNav = inside ? inside.nav : nav;
      dryT = Math.max(0, dryT - dt);
      // 받아 둔 누름: 쏘는 간격이 끝나기 조금 전이나 꺼내는 중에 누른 것. 긴 프레임에 시간이 다 되어도 이번 프레임까지는 살아 있다.
      const q = gunPress.current;
      if (q.arm !== arm) { q.arm = arm; q.left = 0; }
      const kept = q.left > 0;
      q.left = Math.max(0, q.left - dt);
      if (arm.reload && (p.dead || p.asleep)) cancelReload(arm);
      const reserve = countItem(exp.bag, gun.ammo);
      const t = tickFirearm(arm, gun, eq.wear.mag ?? 0, reserve, dt);
      if (t.done) {
        const moved = loadMagazine(exp.bag, eq, t.load);
        sound.play('reloadEnd');
        if (moved) { setBag([...exp.bag]); markDirty(); }
      }
      // 이번 누름의 조준(휴대폰에서 끌어 정한 방향)은 이 프레임에만 쓴다. 쏘지 못하고 버린 누름의 방향이
      // 남아 나중의 다른 누름에 쓰이지 않게 바로 비운다(받아 둔 누름이면 그때의 방향을 같이 받아 둔다).
      const pressAim = attackPress.current ? releaseAim.current : kept ? q.aim : null;
      const fresh = attackPress.current || kept;
      attackPress.current = false;
      releaseAim.current = null;
      if (!fresh && !(triggerHeld.current && gun.auto)) { if (!triggerHeld.current) releaseTrigger(arm); return; }
      if (p.dead || p.asleep || build.current.on) return;
      if (!ready) {
        // 꺼내는 중에 누른 것은 다 꺼낼 때까지 받아 둔다. 소총은 누른 뒤에 끌어 겨누므로 그 방향을 따라간다.
        const left = (1 - r.draw) * COMBAT.drawTime;
        if (fresh && left > 0) { q.left = left + 0.02; q.aim = touchAim.current ?? pressAim; }
        return;
      }
      const res = pullTrigger(arm, gun, eq.wear.mag ?? 0, fresh);
      if (res.result === 'busy') {
        // 쏘는 간격이 끝나기 조금 전에 누른 것은 받아 둔다(재장전 중이면 버린다).
        if (fresh && !arm.reload && arm.cool > 0 && arm.cool < 0.2) { q.left = arm.cool + 0.02; q.aim = pressAim; }
        return;
      }
      q.left = 0;
      if (res.result === 'empty') {
        sound.play('dryFire');
        if (reserve > 0) reloadRef.current();
        else if (!dryT) { pushFeed(L(`${gun.name} 탄이 없다 · 다른 무기로 바꾸자`, `${gun.name} is out of ammo · Switch weapons`), 'warn'); dryT = 2; }
        return;
      }
      eq.wear.mag = res.mag;
      const targets = horde.alive().map(z => ({ x: z.x, z: z.z, radius: girthOf(z) }));
      const dir = pressAim ?? touchAim.current
        ?? (aim && Math.hypot(aim.x - p.x, aim.z - p.z) > PLAYER.aimDeadzone ? Math.atan2(aim.x - p.x, aim.z - p.z)
          : gunAutoAim(p, gun, targets, tg => seeNav.seeLine(p.x, p.z, tg.x, tg.z)));
      p.facing = dir;
      p.firing = Math.max(gun.fireDelay, 0.35);
      exp.cancel();
      r.repair = null;
      shooting = true;
      hev.length = 0;
      const shot = horde.shoot(p, gun, pelletDirs(gun, dir, Math.random), hev);
      hev.forEach(onHorde);
      shooting = false;
      scene.shotFx(p.x, p.z, p.perch, gun.id, shot.traces, dir, gun.quiet);
      // 실내 총소리는 문밖으로 샌다(9단계): 문 앞에서 건물마다의 배율로 작게. 바깥 좀비가 문 앞으로 살피러 온다.
      if (inside) r.horde.noise.emit(gun.noise, inside.def.door.stand.x, inside.def.door.stand.z, inside.def.leak * INDOOR.leak);
      sound.play(gun.quiet ? 'shotQuiet' : gun.id, { rate: (0.94 + Math.random() * 0.12) * (gun.quiet ? QUIET_RATE[gun.id] ?? 1 : 1) });
      scene.shake(SHOT_FEEL[gun.id].shake * (gun.recoil / GUNS[gun.id].recoil));
      haptic(SHOT_FEEL[gun.id].buzz);
      const broke = wearWeapon(eq);
      if (broke) onBreak(broke.item, broke.wear);
      markDirty();
    };

    /**
     * 운전 한 프레임(11단계): 키·휴대폰 버튼을 운전 입력으로, 꺼진 차에서 가속을 새로 누르면 시동, 차를 움직이고(driveStep) 그 사건
     * (시동이 걸림·엔진이 섬·부딪힘·좀비를 침)을 소리·효과·알림·소음으로 바꾼다. 몸은 운전석(차 가운데)에 둔다.
     */
    const driveFrame = (p: Player, car: Vehicle, sim: number, others: SolidGrid | null) => {
      const r = run.current, k = keys.current, t = driveTouch.current;
      // 키보드는 화면 방향 운전(걷기와 같은 WASD·QE): 누른 쪽으로 차가 꺾어 달리고, 차 뒤쪽을 누르면 브레이크 뒤 후진한다.
      // 휴대폰 버튼은 예전처럼 핸들(◀ ▶)과 페달(가속·후진)이다.
      // 게임패드의 왼쪽 스틱도 화면 방향 운전이다.
      const kb = keyboardMove(code => k.has(code)), km = Math.hypot(kb.x, kb.y) > 0.1 ? kb : padMove.current;
      const brake = k.has('Space') || t.brake;
      const keyed = Math.hypot(km.x, km.y) > 0.1;
      const dir = keyed ? screenToWorld(km.x, km.y, CAMERA.yaw) : null;
      const input: DriveInput = dir ? screenDrive(car, dir.x, dir.z, brake) : {
        throttle: t.throttle, reverse: t.reverse, brake,
        steer: (t.left ? 1 : 0) - (t.right ? 1 : 0),
      };
      // 꺼진 차에서 새로 가려고 하면(방향키·가속 버튼) 시동을 건다.
      const go = keyed || t.throttle;
      if (go && !wasThrottle && car.engine === 'off' && !p.dead && !p.asleep) tryStartRef.current(car);
      wasThrottle = go;
      dev.length = 0;
      const glass = car.glass;
      // 쓰러졌으면 브레이크를 밟아 세운다. 휴대폰은 가방이 운전 단추를 가리므로 가방을 보는 동안에도 세운다(키보드는 그대로 운전한다).
      if (sim > 0) driveStep(car, p.dead || p.asleep || (bagShown.current && coarseRef.current) ? { throttle: false, reverse: false, brake: true, steer: 0 } : input, sim, { grid, extra: r.shelter.zombieGrid, others, half: world.half, zombies: r.horde.zombies }, dev);
      crashT = Math.max(0, crashT - sim);
      for (const e of dev) {
        if (e.type === 'started') { sound.play('engineCatch'); r.horde.noise.emit('engineStart', car.x, car.z); }
        else if (e.type === 'stall') { sound.play('stall'); pushFeed(e.reason === 'fuel' ? L('연료가 바닥났다 · 엔진이 꺼졌다. 연료통이나 주유기로 채우자', 'Out of fuel · Engine died. Refill from a fuel can or a gas pump') : L('차가 다 부서져 엔진이 꺼졌다', 'The car is wrecked and the engine died'), 'danger'); markDirty(); }
        else if (e.type === 'crash') {
          sound.play(e.damage >= 10 ? 'crashHeavy' : 'crash', { rate: 0.9 + Math.random() * 0.2 });
          scene.crashFx(e.x, e.z, car.heading, e.impact);
          scene.shake(Math.min(0.45, 0.06 + e.impact * 0.022));
          haptic(e.damage >= 10 ? [30, 20, 50] : 20);
          r.horde.noise.emit('crash', e.x, e.z, Math.min(1.3, 0.5 + e.impact / 14));
          if (e.damage >= 6 && crashT <= 0) { pushFeed(L(`쾅 · 차 내구도 −${Math.round(e.damage)} (${Math.round((car.dur / specOf(car).maxDur) * 100)}%)`, `Crash · Car durability −${Math.round(e.damage)} (${Math.round((car.dur / specOf(car).maxDur) * 100)}%)`), e.damage >= 15 ? 'danger' : 'warn'); crashT = 1.5; }
          markDirty();
        } else if (e.type === 'ram') {
          hev.length = 0;
          shooting = true;
          r.horde.ram(e.z, e.damage, e.x, e.zz, e.knock, hev, p.level);
          hev.forEach(onHorde);
          shooting = false;
          r.horde.noise.emit('crash', e.x, e.zz, 0.6);
          scene.shake(ramShake(e.impact, e.z.kind === 'armored' || e.z.kind === 'bloater' || !!e.z.boss));
          markDirty();
        }
      }
      if (!glass && car.glass) sound.play('glass');
      // 몸은 운전석에(좀비는 차체를 노린다). 걷지 않는 동안에도 무적·숨 고르기 시간은 흐른다.
      seatedStep(p, sim);
      p.x = car.x; p.z = car.z; p.facing = car.heading;
      r.horde.hull = hullOf(car);
      // 차 소리: 공회전·천천히·빠르게·급가속(서 있다가 밟음). 밤에는 좀비가 더 멀리서 듣는다(zombies.ts의 밤 청력).
      carNoiseT -= sim;
      if (car.engine === 'running' && carNoiseT <= 0) {
        const sp = Math.abs(car.speed), top = specOf(car).top;
        const kind = input.throttle && sp < top * 0.3 ? 'rev' : sp < 0.5 ? 'idle' : sp < 6 ? 'driveSlow' : 'driveFast';
        r.horde.noise.emit(kind, car.x, car.z);
        carNoiseT = NOISE[kind].every;
      }
    };

    const frame = (now: number) => {
      const dt = previous ? Math.min((now - previous) / 1000, 0.1) : 0;
      previous = now;
      const p = player.current;
      const { exp, painter, horde, eq } = run.current;
      const pt = pointer.current;
      const aim = live.current && pt && !p.dead && !p.asleep && !run.current.driving ? scene.pick(pt.x, pt.y) : null;
      // 낮과 밤(7단계): 시계에 맞춘 빛, 화면 가장자리 어둠, 좀비의 밤 행동. 메뉴에서도 마지막 시각의 빛으로 보인다.
      // 날씨(33단계)는 그 빛에 덧입히고, 비가 오면 바깥 좀비가 덜 듣고 안개가 끼면 덜 본다.
      const weather = weatherAt(run.current.seed, clock.current.game), light = weatherLight(lightAt(clock.current.game), weather);
      scene.setDaylight(light);
      scene.setRain(weather.rain);
      horde.senses = weatherSenses(weather);
      horde.night = light.dark;
      // 손전등(15단계): 비추는 동안 그 빛이 어둠 속에서 두드러지는 만큼 좀비가 멀리서 본다.
      const torch = run.current.torch, lit = torchLit(torch, { driving: !!run.current.driving, asleep: p.asleep, dead: p.dead });
      const inTorch = run.current.indoors.active;
      scene.setTorch(!run.current.driving && hasTorch(exp.bag), lit ? torchPower(torch) : 0, inTorch ? inTorch.horde.nav.sightReach(p.x, p.z, p.facing, 24) : null);
      horde.torch = torchExposure(lit, light.dark);
      for (const inside of run.current.indoors.list.values()) { inside.horde.night = light.dark; inside.horde.torch = torchExposure(lit, light.dark, inside.def.mood.dark); }
      const v = Math.round(light.dark * 100) / 100;
      if (v !== veil && nightVeil.current) { veil = v; nightVeil.current.style.opacity = String(v); }
      if (live.current) {
        // 드나들기(9단계): 문이 열리고 화면이 어두워진 사이에 자리를 옮기고, 밝아지면 등 뒤로 문을 닫는다.
        const tr = run.current.trans;
        /** 실내 그림을 기다리는 중(10단계): 화면이 어둡고 몸이 멈춰 있으니 세상(좀비·생존 수치)도 멈춘다. */
        let loading = false;
        if (tr) {
          // 쓰러지면 그 자리에서 그만둔다(stepTransition): 쓰러진 몸을 문 너머로 옮기지 않는다.
          // 10단계: 들어갈 건물의 실내 그림(따로 묶인 모듈)이 아직 없으면 어두운 화면에서 기다린다(받기가 실패했으면 다시 받는다).
          const ready = !tr.entering || scene.interiorReady;
          if (!ready) void scene.loadInterior().catch(() => undefined);
          const st = stepTransition(tr, dt, p.dead, ready);
          loading = !!st.waiting;
          if (st.timedOut) pushFeed(L(`${tr.it.def.name}: 안을 불러오지 못했다 · 연결을 확인하고 다시 들어가 보자(계속 안 되면 새로고침)`, `${tr.it.def.name}: Could not load the inside · Check your connection and try again (reload if it keeps failing)`), 'warn');
          if (st.swap) {
            throws.current.clear(); scene.clearThrows();
            const ind = run.current.indoors;
            if (tr.entering) {
              const first = !tr.it.populated;
              hev.length = 0;
              ind.enter(tr.it.def.id, p, light.dark, hev);
              scene.setInterior(tr.it.def);
              const place = tr.it.def.place;
              // 16단계: 구역의 새 장소는 지역처럼 위험도와 한 줄 안내를 띄운다.
              if (first && place) {
                showToastRef.current(L(`새 장소 · 위험 ${place.riskLabel}`, `New place · Risk ${place.riskLabel}`), tr.it.def.name);
                pushFeed(place.intro, place.risk >= 4 ? 'danger' : 'warn');
              }
              pushFeed(L(`${tr.it.def.name}에 들어왔다${first && light.dark > 0.5 ? ' · 밤이라 안이 더 어둡다' : ''}`, `Entered ${tr.it.def.name}${first && light.dark > 0.5 ? ' · Darker inside at night' : ''}`), 'info');
            } else {
              ind.exit(p);
              scene.setInterior(null);
              pushFeed(L('밖으로 나왔다', 'Back outside'), 'info');
            }
            markDirty();
          }
          if (st.done) {
            run.current.trans = null;
            // 들어가다 그만두었으면(실내 그림이 오지 않음) 열어 둔 출입문도 다시 닫는다. 쓰러져 그만둔 것은 그대로 둔다.
            if (!st.cancelled || st.timedOut) {
              const before = tr.it.entrance.state;
              tr.it.closeBehind();
              // 옮길 때 적은 저장에는 출입문이 열려 있다: 닫았으면 다시 적는다(다음 저장까지 열린 문으로 남지 않게).
              if (before !== tr.it.entrance.state) { sound.play('doorClose'); markDirty(); }
            }
          }
          if (fadeVeil.current) fadeVeil.current.style.opacity = String(st.fade);
        }
        const frozen = !!run.current.trans;
        // 지금 있는 곳(9단계): 건물 안이면 그 건물의 충돌·길찾기·무리, 밖이면 바깥 것.
        const inside = run.current.indoors.active;
        const H = inside ? inside.horde : horde, G = inside ? inside.grid : grid, W = inside ? inside.world : world;
        // 맞힌 순간: 아주 잠깐 세상을 멈춘다(그림은 계속 그린다).
        const sim = hitStop > 0 || loading ? 0 : dt;
        hitStop = Math.max(0, hitStop - dt);
        tiredT = Math.max(0, tiredT - dt);
        screamT = Math.max(0, screamT - dt);
        const pressed = (code: string) => keys.current.has(code);
        const k = keyboardMove(pressed);
        const m = latch.update(k.x, k.y, dt);
        const s = stick.current;
        // 11단계: 탄 차와 차 격자. 탔으면 몸은 걷지 않는다(WASD는 운전).
        const car = inside ? null : run.current.driving;
        const cg = syncCarGrids(run.current.vehicles, car);
        horde.vehicles = cg.all;
        if (!car) horde.hull = null;
        clawT = Math.max(0, clawT - sim);
        // 총을 든 동안은 겨누는 중이라 걸어도 조준점을 본다. 근접 무기·맨손은 걸을 때 가는 쪽을 본다(engine.step).
        const heldNow = gunOf(run.current.eq), optic = run.current.eq.wear.optic;
        // 총이 부서졌거나 차에 탔거나 건설 중이면 켜 둔 조준을 끈다(끝난 뒤 저절로 다시 조준하지 않게).
        if (sight.current.on && (!heldNow || car || build.current.on)) aimOff(true);
        // 조준(21단계): 총을 다 꺼내 든 채 오른쪽 단추(V·휴대폰 버튼)를 누른 동안. 가방·건설·운전·잠 동안은 안 된다.
        const sighting = !!heldNow && (sight.current.hold || sight.current.on) && live.current && !frozen && !car && !p.dead && !p.asleep && !bagShown.current && !build.current.on && !toss.current.item && run.current.draw >= 1;
        if (sighting) {
          // 포인터가 화면 가운데에서 먼 쪽으로 시야를 내민다. 포인터가 없으면(휴대폰) 끌어서 겨눈 쪽, 아니면 바라보는 쪽.
          const o = OPTICS[optic ?? 'iron'], reach = o.ahead * (inside ? 0.45 : 1), off = pt ? scene.offsetAt(pt.x, pt.y) : null;
          const dir = off ? Math.atan2(off.x, off.z) : touchAim.current ?? p.facing;
          const far = off ? reach * Math.min(1, Math.hypot(off.x, off.z) / SIGHT_REACH) : reach * 0.8;
          scene.setSight({ x: Math.sin(dir) * far, z: Math.cos(dir) * far, zoom: o.zoom });
        } else scene.setSight(null);
        const nowSight = sighting ? optic ?? 'iron' : null;
        if (nowSight !== shownSight) { shownSight = nowSight; setSightUi(nowSight); }
        const input = frozen || car ? { moveX: 0, moveY: 0, run: false, aim: null } : { moveX: m.x || s.x || padMove.current.x, moveY: m.y || s.y || padMove.current.y, run: k.run || touchRun.current || stickRun.current, aim, aimHold: !!heldNow, sighting, slow: run.current.using ? treatMoveMul(run.current.using.item) : 1 };
        // 31단계: 달리던 채로 쓰기 시작했으면 걸음만 늦춘다. 달리기에서 손을 뗐다가 다시 달리면 그만둔다.
        const taking = run.current.using;
        if (taking && !input.run) taking.free = true;
        else if (taking && !taking.free) input.run = false;
        if (frozen || car) { attackPress.current = false; triggerHeld.current = false; }
        const moving = Math.hypot(input.moveX, input.moveY) > 0.1;
        // 휘두를 방향: 마우스 조준점(몸 위를 가리키면 무시), 없으면(휴대폰·키보드만) 가까운 좀비 쪽.
        const swingDir = () => swingDirection(p, aim, H.zombies.filter(z => z.state !== 'dead').map(z => ({ x: z.x, z: z.z, radius: girthOf(z) })));
        const eqNow = run.current.eq, gun = gunOf(eqNow);
        // 무기를 꺼내 드는 동작(8단계): 다 꺼내야 휘두르거나 쏜다.
        run.current.draw = Math.min(1, run.current.draw + sim / COMBAT.drawTime);
        const ready = run.current.draw >= 1;
        // 던지기(39단계): 겨눌 수 없게 되면 거둔다.
        let tossAt: { x: number; z: number } | null = null;
        toss.current.since += sim;
        if (toss.current.item && (car || p.dead || p.asleep || build.current.on || frozen || !countItem(run.current.exp.bag, toss.current.item))) readyTossRef.current(null);
        if (car) {
          // 운전 중에는 휘두르거나 쏘지 않는다.
        } else if (toss.current.item) {
          tossAt = throwFrame(p, aim, !frozen);
        } else if (gun) {
          gunFrame(p, aimed(gun, optic, sighting), aim, sim, ready && !frozen);
        } else if (attackPress.current) {
          // 휘두르면 뒤지던 것은 그만둔다. 숨이 모자라면 휘두르지 않고 알리기만 한다.
          // 감시탑 위에서는 손이 닿지 않으니 휘두르지 않는다(멀리서 막으려면 총을 든다, 8단계).
          // 무기를 꺼내는 중이거나 부러진 무기의 휘두르기가 아직 끝나지 않았으면 누른 것을 그대로 두었다가, 지금 든 무기로
          // 휘두를 수 있게 되는 대로 휘두른다(맨주먹 모습으로 옛 무기가 맞히지 않게 옛 휘두르기에는 이어 붙이지 않는다).
          const stale = !!p.swing && p.swing.weapon.id !== weaponOf(eqNow).id, able = !p.dead && !p.perch && !p.asleep;
          attackPress.current = able && (!ready || stale);
          const r = !able || attackPress.current ? 'ignored' : pressAttack(p, weaponOf(eqNow), swingDir());
          if (r === 'swing') { exp.cancel(); run.current.repair = null; addFatigue(p, FATIGUE.swing); }
          else if (r === 'tired') onTired();
        }
        // 휴대폰 조준(끌어서 정한 방향)은 몸을 그쪽으로 돌린다(조준점이 없을 때).
        const ta = touchAim.current;
        if (ta !== null && !input.aim) input.aim = { x: p.x + Math.sin(ta) * 4, z: p.z + Math.cos(ta) * 4 };
        // 던지려고 겨누는 동안은 떨어질 자리를 본다.
        if (tossAt) { input.aim = tossAt; input.aimHold = true; }
        // 긴 프레임은 잘게 나눠 진행한다(벽을 뚫지 않게). 지은 구조물도 막는다(출입문은 지나간다).
        const blockers = inside ? inside.playerGrid : run.current.shelter.playerGrid;
        if (car) driveFrame(p, car, sim, cg.others);
        else {
          // 세워 둔 차도 벽처럼 막는다(건물 안에는 차가 없다).
          const cars = inside ? null : cg.all;
          let left = sim;
          const strode = p.stride;
          while (left > 1e-4) { const h = Math.min(left, MAX_STEP); step(p, input, h, G, W, CAMERA.yaw, blockers, cars); left -= h; }
          // 발소리(25단계): 발이 땅에 닿는 순간에. 달리면 크고(좀비도 더 멀리서 듣는다), 건물 안은 마룻바닥 소리.
          if (moving && !p.dead && !p.perch && footfall(strode, p.stride)) sound.play(p.running ? (inside ? 'runIn' : 'run') : inside ? 'stepIn' : 'step', { rate: 0.9 + Math.random() * 0.2 });
        }
        const swung = updateSwing(p, sim, swingDir);
        if (swung === 'tired') onTired();
        if (swung === 'next') addFatigue(p, FATIGUE.swing);
        if (swung === 'strike' && p.swing) {
          const w = p.swing.weapon;
          // 무기마다 다른 휘두르는 소리·자국·맞는 소리(8단계).
          sound.play(w.style === 'sweep' ? 'swingHeavy' : w.style === 'stab' ? 'stab' : 'swing', { rate: 0.95 + Math.random() * 0.1 });
          scene.swingFx(p.x, p.z, p.swing.dir, w.range + 0.3, w.style === 'sweep' ? 1.35 : w.style === 'stab' ? 0.4 : 1);
          hitSound = w.style === 'sweep' ? { hit: 'hitHeavy', kill: 'kill' } : w.style === 'stab' ? { hit: 'hitStab', kill: 'kill' } : { hit: 'hit', kill: 'kill' };
          hitWith = w.id as WeaponId;
          hev.length = 0;
          const hits = H.strike(p, w, p.swing.dir, hev);
          hev.forEach(onHorde);
          hitSound = { hit: 'hit', kill: 'kill' };
          // 맞힌 휘두르기마다 무기가 닳는다(맨주먹은 닳지 않는다).
          if (hits > 0) { const broke = wearWeapon(run.current.eq); if (broke) onBreak(broke.item, broke.wear); }
        }
        // 소리: 걷고 달리고 뒤질 때. 좀비가 듣고 살피러 온다.
        stepT -= sim; searchT -= sim;
        if (!p.dead && moving && stepT <= 0) {
          const kind = p.running ? 'run' : 'step';
          H.noise.emit(kind, p.x, p.z);
          stepT = NOISE[kind].every;
        }
        if (exp.search && searchT <= 0) { H.noise.emit('search', p.x, p.z); searchT = NOISE.search.every; }

        // 16단계: 경보가 걸린 것에 처음 손댔다. 울리는 동안 건물 안과 문 앞 바깥에 경적만큼 들린다(나가도 이어 울린다).
        const touching = exp.search?.loot;
        if (inside && touching?.alarm && exp.status(touching.id) === 'closed' && inside.trip(touching)) pushFeed(L('도난 경보가 울린다 · 안팎의 좀비가 몰려온다', 'A burglar alarm goes off · Zombies inside and out are coming'), 'danger');
        for (const it of run.current.indoors.list.values()) {
          const at = it.def.door.stand;
          if (it.ring(sim, horde, inside === it) && (inside === it || (!inside && Math.hypot(at.x - p.x, at.z - p.z) <= HEAR_FAR))) sound.play('horn');
        }
        const ev = p.dead ? null : exp.tick(sim, p.x, p.z, moving);
        if (ev) onEvent(ev);

        hev.length = 0;
        H.update(sim, p, hev);
        hev.forEach(onHorde);
        // 39단계: 날아가는 것과 불.
        if (throws.current.busy) {
          throwEv.length = 0;
          throws.current.tick(sim, { horde: H, nav: inside ? inside.nav : nav, player: p }, throwEv);
          throwEv.forEach(onThrow);
          const f = throws.current.fires[0];
          if (f && (crackleT -= sim) <= 0) { crackleT = 0.5; const d = Math.hypot(f.x - p.x, f.z - p.z); if (d < 22) sound.play('crackle', { pan: panOf(f.x, f.z), gain: distanceGain(d, 3, 22, 0.9), rate: 0.9 + Math.random() * 0.2 }); }
        }
        if (inside) {
          // 9단계: 건물 안에 있는 동안 바깥 무리는 문 앞의 대역을 두고 돈다(보이지 않으니 쫓지 못하고, 새어 나간 소리만
          // 듣는다). 습격 무리는 쉘터를 그대로 친다. 문 앞까지 온 놈은 문을 두드리거나(닫힘) 따라 들어온다(열림·부서짐).
          const stand = inside.def.door.stand;
          Object.assign(ghost, { x: stand.x, z: stand.z, vx: 0, vz: 0, dead: false, health: PLAYER.maxHealth, invuln: 0, perch: 0 });
          hevOut.length = 0;
          horde.update(sim, ghost, hevOut);
          for (const e of hevOut) if (e.type === 'removed' || e.type === 'drop' || e.type === 'structureHit' || e.type === 'pricked' || e.type === 'tripped') onHorde(e);
          hevOut.length = 0; indEv.length = 0;
          bangT = Math.max(0, bangT - sim);
          breachT = Math.max(0, breachT - sim);
          inside.pressure(sim, horde, p, hevOut, indEv);
          for (const e of hevOut) if (e.type === 'removed') scene.clearCorpse(e.z.id);
          for (const e of indEv) onIndoor(e);
        }
        // 40단계: 자동 포탑. 바깥 무리만 쏘므로 건물 안에 있어도, 멀리 나가 있어도 돈다.
        guardEv.length = 0; hev.length = 0;
        guards.tick(sim, run.current.shelter, horde, p.level, Math.random, guardEv, hev);
        guardEv.forEach(onGuard);
        hev.forEach(onHorde);
        // 24단계: 쉘터 안까지 들어온 습격 무리는 플레이어가 나가면 뚫린 곳으로 도로 나온다.
        if (!frozen && !p.dead) {
          hev.length = 0;
          run.current.indoors.spill(sim, horde, inside?.def.door.stand ?? p, !inside, hev);
          hev.forEach(onHorde);
        }
        // 16단계: 건물 안의 마지막 좀비가 쓰러졌다(실내 좀비는 다시 나지 않는다).
        const safeNow = inside?.safe && !inside.def.home ? inside : null;
        if (safeNow && safeSeen.it === safeNow && !safeSeen.safe) { pushFeed(L(`${safeNow.def.name}: 남은 좀비가 없다 · 지도에 안전으로 적었다`, `${safeNow.def.name}: No zombies left · Marked safe on the map`), 'info'); markDirty(); }
        safeSeen = { it: inside, safe: !!safeNow };
        const shelter = run.current.shelter;
        if (build.current.on) buildFrame(p, aim, sim);

        // 게임 시계(7단계): 깨어 있으면 현실 1초에 1분, 자는 동안은 훨씬 빨리. 쓰러진 뒤에는 멈춘다.
        // 생존 수치도 게임이 돌아가는 동안만 준다(멈춤·가방·지도를 연 동안은 이 블록이 돌지 않는다).
        needEv.length = 0; fatigueEv.length = 0;
        const sl = run.current.sleep, before = clock.current.game;
        if (!p.dead && p.asleep && sl) {
          const minutes = Math.min(sim * SLEEP.minutesPerSecond, Math.max(0, sl.until - clock.current.game));
          clock.current.game += minutes;
          tickSleep(p, minutes, needEv, fatigueEv, run.current.driving ? SLEEP.nap.recoverMul : 1);
        } else if (!p.dead) {
          clock.current.game += sim * DAY.minutesPerSecond;
          tickSurvival(p, sim, needEv);
          tickBoost(p, sim);
          tickFatigue(p, sim, { working: !!exp.search || !!run.current.repair, night: light.dark }, fatigueEv);
        }
        // 손전등 건전지(15단계): 비추는 동안만 게임 시간대로 닳는다.
        torchEv.length = 0;
        tickTorch(torch, exp.bag, lit ? sim * DAY.minutesPerSecond : 0, torchEv);
        for (const e of torchEv) onTorch(e);
        for (const e of needEv) onNeed(e);
        for (const e of fatigueEv) onFatigue(e);

        // 쉘터 시설(18단계): 시계만 맞추면 지금 값이 정해진다. 도는 발전기는 둘레 좀비를 부른다. 알림은 쉘터 가까이 있을 때만.
        for (const e of shelter.tick(clock.current.game, weather.rain)) {
          const ear = earOf(p);
          if (Math.hypot(e.structure.x - ear.x, e.structure.z - ear.z) > HEAR_CANS) continue;
          if (e.type === 'ripe') pushFeed(L('텃밭의 채소가 다 자랐다', 'The garden vegetables are ripe'), 'info');
          else { pushFeed(L('발전기 연료가 떨어졌다 · 마당이 어두워졌다', 'Generator is out of fuel · The yard went dark'), 'warn'); sound.play('stall'); }
        }
        const gen = shelter.power();
        if (gen && !p.dead && (genNoiseT -= sim) <= 0) { genNoiseT = NOISE.generator.every; horde.noise.emit('generator', gen.x, gen.z); }

        // 보급 순환(20단계): 새 주가 되면 위험한 지역의 비운 바깥 자리 일부가 다시 찬다. 가까운 곳은 멀어진 뒤에 찬다.
        exp.week = weekOf(clock.current.game);
        exp.round = roundOf(clock.current.game);
        if (!p.dead && (restockT -= sim) <= 0) {
          restockT = 2;
          const at = inside?.def.door.stand ?? p, ids = exp.restock(at.x, at.z);
          if (ids.length) {
            for (const id of ids) scene.setLoot(id, 'closed');
            if (cycleTold.current.week !== exp.week) pushFeed(L('한 주가 지났다 · 위험한 지역에 누군가 새 짐을 두고 갔다', 'A week has passed · Someone left new supplies in the dangerous areas'), 'info');
            cycleTold.current.week = exp.week;
            markDirty();
          }
          // 32단계: 이틀마다 다 주운 바닥 자리 일부에 새 물건이 놓인다.
          if (exp.restockGround(inside ? [at, p] : [at])) {
            if (cycleTold.current.round !== exp.round) pushFeed(L('집과 길가에 새 물건이 보인다 · 이틀마다 조금씩 채워진다', 'New items in houses and along the roads · They refill a little every two days'), 'info');
            cycleTold.current.round = exp.round;
            markDirty();
          }
        }

        // 날씨가 바뀌었다(33단계). 이어하거나 새로 시작한 때의 날씨와, 자는 동안 지나간 것은 알리지 않는다.
        if (cycleTold.current.weather !== weather.kind) {
          // 판을 시작했다: 지난 판에서 쫓기던 긴장이 이어지지 않게 한다.
          if (!cycleTold.current.weather) Object.assign(mood, calmMood());
          if (cycleTold.current.weather && !p.asleep && !p.dead) pushFeed(WEATHER_NEWS[weather.kind], weather.kind === 'fog' || weather.kind === 'storm' ? 'warn' : 'info');
          cycleTold.current.weather = weather.kind;
        }

        // 밤 무리 이동(20단계): 정한 시각을 넘는 순간 국도 끝에서 나선다. 습격이 코앞이거나 왔으면 그 밤은 거른다.
        const herdNight = nightOf(clock.current.game), herd = herdNight === null ? null : herdPlan(run.current.seed, herdNight);
        if (herd && !p.dead && before < herd.at && clock.current.game >= herd.at && !run.current.raids.pressing) {
          const at = inside?.def.door.stand ?? p;
          hev.length = 0;
          if (horde.passBy(herd, at.x, at.z, hev)) { cycleTold.current.herd = false; markDirty(); }
          hev.forEach(onHorde);
        }
        if (!cycleTold.current.herd && !inside && horde.zombies.some(z => z.march && z.state !== 'dead' && Math.hypot(z.x - p.x, z.z - p.z) < HERD.notice)) {
          cycleTold.current.herd = true;
          sound.play('groanFar');
          pushFeed(L('국도를 따라 무리가 지나간다 · 소리를 죽이고 비켜서자', 'A horde is passing along the highway · Keep quiet and step aside'), 'warn');
        }

        // 우두머리(36단계): 가까워지면 제자리에 선다.
        if (!p.dead && !inside) {
          hev.length = 0;
          horde.wakeBoss(p.x, p.z, hev);
          hev.forEach(onHorde);
        }

        // 보급품 투하(29단계): 낮에 비행기가 지나가며 상자를 떨어뜨린다. 자는 동안에는 소리 없이 지나가고 깬 뒤 알린다.
        if (!p.dead) {
          const sup = run.current.supply, at = inside?.def.door.stand ?? p, now = clock.current.game;
          for (const e of sup.passed(before, now)) onSupply(e, at, !!p.asleep, !!inside);
          const n = sup.now(now), id = n?.phase === 'down' ? supplyId(n.plan.day) : null;
          if ((exp.crates[0]?.id ?? null) !== id) {
            exp.setCrate(sup.crate(now));
            for (const c of exp.crates) makeRoom(run.current.vehicles, supplySolid(c), grid, world.half);
            markDirty();
          }
          // 상자 둘레의 무리: 플레이어가 가까이 있을 때 한 번만 세운다(먼 곳에 세우면 곧 치워진다).
          if (n?.phase === 'down' && id && sup.guarded !== n.plan.day && exp.status(id) === 'closed' && Math.hypot(n.plan.x - at.x, n.plan.z - at.z) < SUPPLY.guardDist) {
            sup.guarded = n.plan.day;
            const kinds = supplyGuards(n.plan.day);
            hev.length = 0;
            horde.gather(kinds, guardSpots(n.plan, kinds.length), n.plan, at.x, at.z, hev);
            hev.forEach(onHorde);
            markDirty();
          }
        }

        // 구조 신호(37단계): 통신탑 가까이에서 버티는 동안만 나아간다.
        if (!p.dead) {
          rescueEv.length = 0;
          run.current.rescue.tick(sim, !inside && run.current.rescue.near(p.x, p.z), rescueEv);
          for (const e of rescueEv) onRescue(e, p);
        }

        // 밤 습격(7단계): 게임 시계로만 정하고 진행한다. 경고가 오면 잠을 깨운다.
        if (!p.dead) {
          raidEv.length = 0;
          run.current.raids.tick(clock.current.game, { standing: shelter.standing().length, raiders: raidersLeft(), turrets: shelter.turrets().length }, raidEv);
          for (const e of raidEv) onRaid(e, p);
        }
        // 자는 중: 깰 시각이 되었거나 좀비가 가까이 왔으면 깬다.
        if (p.asleep && run.current.sleep) {
          if (clock.current.game >= run.current.sleep.until - 1e-6) wakeRef.current('rested');
          // 잠근 차 안에서는 가까이 온 것만으로 깨지 않는다. 두드리면 깬다(vehicleHit).
          // 쉘터 안에서는 안에 들어온 것만 본다(바깥 것이 문·창을 두드리면 onIndoor가 깨운다).
          else if (inside ? inside.horde.alive().length : !run.current.driving && horde.alive().some(z => Math.hypot(z.x - p.x, z.z - p.z) < SLEEP.wakeDist)) wakeRef.current('near');
        }

        // 아이템을 쓰는 중: 달리거나 맞거나 휘두르거나 쏘면 그만둔다(걷는 것은 괜찮다, 31단계). 다 쓰면 그때 한 개를 뺀다.
        const u = run.current.using;
        if (u) {
          const cue = USE_SOUND[u.item] ?? (itemInfo(u.item).category === 'medical' ? 'wrap' : null), beat = Math.ceil(u.t / USE_BEAT);
          const r = tickUse(u, p, exp.bag, sim, breaksUse(u, p, input.run, hurtNow));
          if (!r && cue && Math.ceil(u.t / USE_BEAT) > beat) sound.play(cue, { rate: 0.92 + Math.random() * 0.16 });
          if (r) {
            run.current.using = null;
            const name = ITEMS[r.item].name;
            if (r.type === 'done') {
              sound.play('use');
              const g = r.gained, parts = [[L('체력', 'Health'), g.health], [L('활력', 'Vigor'), g.boost], [L('허기', 'Hunger'), g.hunger], [L('갈증', 'Thirst'), g.thirst], [L('스태미나', 'Stamina'), g.stamina]] as const;
              pushFeed(`${name} · ${parts.filter(([, v]) => Math.round(v)).map(([k, v]) => `${k} ${v > 0 ? '+' : ''}${Math.round(v)}`).join(' · ')}`, 'item');
              setBag([...exp.bag]);
              markDirty();
            } else if (!p.dead) pushFeed(L(`${name}: 그만두었다`, `${name}: Stopped`), 'info');
          }
        }

        // 문에 하는 일(9단계): 열쇠로 열기·사슬 끊기. 움직이거나 맞거나 휘두르거나 쏘면 그만둔다. 사슬을 끊는 동안은
        // 쇳소리가 둘레(바깥 문이면 바깥 무리, 실내 문이면 그 건물 무리)에 들린다.
        const dw = run.current.doorWork;
        if (dw) {
          const owner = run.current.indoors.get(dw.building), d = owner.doors.get(dw.door) ?? owner.windows.get(dw.door);
          // 사슬은 근접 무기로만 끊는다: 하는 사이 총·맨손으로 바꾸면 그만둔다.
          const lostTool = dw.kind === 'force' && (!run.current.eq.weapon || !!gunOf(run.current.eq));
          if (!d || p.dead || moving || hurtNow || p.swing || p.firing > 0 || (dw.kind === 'mend' ? !dw.rebuild && d.state === 'broken' : d.state !== 'locked') || lostTool) {
            run.current.doorWork = null;
            if (d && !p.dead && (dw.kind === 'mend' || d.state === 'locked')) pushFeed(L(`${d.def.name}: 그만두었다`, `${d.def.name}: Stopped`), 'info');
          } else {
            dw.t += sim;
            const at = dw.outside ? owner.def.door : { x: owner.def.ox + d.def.x, z: owner.def.oz + d.def.z };
            const bus = dw.outside ? horde.noise : owner.horde.noise;
            if (dw.kind === 'force' && (dw.noiseT -= sim) <= 0) {
              dw.noiseT = INDOOR.forceNoiseEvery;
              sound.play('force', { rate: 0.9 + Math.random() * 0.2 });
              bus.emit('hit', at.x, at.z, 1.2);
            }
            if (dw.t >= dw.total) {
              run.current.doorWork = null;
              if (dw.kind === 'mend') {
                const bodies = [{ x: p.x, z: p.z, r: PLAYER.radius }, ...owner.horde.alive().map(z => ({ x: z.x, z: z.z, r: ZOMBIE_TYPES[z.kind].radius }))];
                const res = owner.mend(dw.door, exp.bag, bodies);
                if (!res.ok) { pushFeed(`${d.def.name}: ${res.reason}`, 'warn'); sound.play('deny'); }
                else {
                  sound.play('build');
                  scene.buildFx(at.x, at.z);
                  // 망치질은 집 밖에도 들린다(구조물을 고칠 때와 같다).
                  horde.noise.emit('search', owner.def.door.stand.x, owner.def.door.stand.z);
                  pushFeed(L(`${d.def.name}${res.rebuilt ? `${objectParticle(d.def.name)} 다시 막았다` : ` 수리 · 내구도 +${Math.round(res.amount)}`} (${Math.round(d.hp)}/${d.def.hp})`, `${res.rebuilt ? `Blocked again: ${d.def.name}` : `Repaired ${d.def.name} · Durability +${Math.round(res.amount)}`} (${Math.round(d.hp)}/${d.def.hp})`), 'item');
                  setBag([...exp.bag]);
                  markDirty();
                }
              } else if (dw.kind === 'unlock') {
                const key = d.def.key;
                if (owner.unlock(dw.door, exp.bag)) {
                  sound.play('doorOpen');
                  pushFeed(L(`${d.def.name}${objectParticle(d.def.name)} 열었다${key ? ` · ${ITEMS[key].name}${subjectParticle(ITEMS[key].name)} 자물쇠에 꽂아 두었다` : ''}`, `Opened ${d.def.name}${key ? ` · Left ${ITEMS[key].name} in the lock` : ''}`), 'item');
                  setBag([...exp.bag]);
                  pruneQuick(run.current.quick, exp.bag, run.current.eq);
                  markDirty();
                }
              } else if (owner.force(dw.door)) {
                sound.play('collapse');
                bus.emit('hit', at.x, at.z, 1.6);
                pushFeed(L(`사슬을 끊었다 · ${d.def.name}${subjectParticle(d.def.name)} 열렸다`, `Broke the chain · ${d.def.name} is open`), 'item');
                const broke = wearWeapon(run.current.eq);
                if (broke) onBreak(broke.item, broke.wear);
                markDirty();
              }
            }
          }
        }

        // 고치거나 다시 짓는 중(6단계): 움직이거나 맞거나 휘두르면 그만둔다. 다 되면 그때 재료를 뺀다.
        const rp = run.current.repair;
        if (rp) {
          const s = shelter.get(rp.id);
          if (!s || p.dead || moving || hurtNow || p.swing || (rp.kind === 'repair' && s.hp <= 0)) {
            run.current.repair = null;
            if (s && !p.dead) pushFeed(L(`${STRUCTURES[s.kind].name}: ${rp.kind === 'rebuild' ? '다시 짓기' : '수리'}를 그만두었다`, `${STRUCTURES[s.kind].name}: Stopped ${rp.kind === 'rebuild' ? 'rebuilding' : 'repairing'}`), 'info');
          } else if ((rp.t += sim) >= rp.total) {
            run.current.repair = null;
            const bodies = [{ x: p.x, z: p.z, r: PLAYER.radius }, ...horde.alive().map(z => ({ x: z.x, z: z.z, r: ZOMBIE_TYPES[z.kind].radius }))];
            const r = shelter.repair(s.id, exp.bag, bodies);
            const name = STRUCTURES[s.kind].name;
            if (!r.ok) { pushFeed(`${name}: ${r.reason}`, 'warn'); sound.play('deny'); }
            else {
              if (r.rebuilt) clearUnder(s, p);
              sound.play('build');
              scene.buildFx(s.x, s.z);
              horde.noise.emit('search', s.x, s.z);
              pushFeed(r.rebuilt ? L(`${name}${objectParticle(name)} 다시 세웠다`, `Rebuilt ${name}`) : L(`${name} 수리 · 내구도 +${Math.round(r.amount)} (${Math.round(s.hp)}/${STRUCTURES[s.kind].maxHp})`, `Repaired ${name} · Durability +${Math.round(r.amount)} (${Math.round(s.hp)}/${STRUCTURES[s.kind].maxHp})`), 'item');
              setBag([...exp.bag]);
              setStanding(shelter.standing().length);
              noteStageRef.current();
              markDirty();
            }
          }
        }
        // 작업대에서 하는 일(17단계): 움직이거나 맞거나 휘두르거나 다른 것을 쓰면 그만둔다. 하나가 다 되면 그때 재료를 쓰고 넣는다.
        const kw = run.current.craftWork;
        if (kw) {
          const r = run.current, s = shelter.get(kw.bench), stopped = !s || s.hp <= 0 || p.dead || moving || hurtNow || !!p.swing || p.firing > 0 || !!r.using || !!r.repair;
          if (stopped) {
            r.craftWork = null;
            if (!p.dead) pushFeed(L(`작업대: 그만두었다${kw.made ? ` · ${kw.made}개는 만들었다` : ''}`, `Workbench: Stopped${kw.made ? ` · Made ${kw.made}` : ''}`), 'info');
          } else {
            kw.t += sim;
            if (kw.loud && (kw.noiseT -= sim) <= 0) {
              kw.noiseT = NOISE.craft.every;
              sound.play('build', { rate: 0.9 + Math.random() * 0.2 });
              horde.noise.emit('craft', s.x, s.z);
            }
            if (kw.t >= kw.total) {
              const from = [exp.bag, ...shelter.stores()];
              if (kw.recipe) {
                const rc = recipeOf(kw.recipe), done = craft(rc, from), name = ITEMS[rc.out.item].name;
                if (done.ok) { kw.made++; kw.left--; kw.t = 0; }
                else kw.left = 0;
                if (!done.ok) { pushFeed(L(`작업대: ${done.reason}`, `Workbench: ${done.reason}`), 'warn'); sound.play('deny'); }
                if (kw.left <= 0) {
                  r.craftWork = null;
                  if (kw.made) {
                    sound.play('build');
                    pushFeed(L(`${name} ${kw.made}개를 만들었다${itemInfo(rc.out.item).kit ? ` · 건설(${coarseRef.current ? '망치 버튼' : 'B'})에서 세우자` : ''}`, `Made ${name} ×${kw.made}${itemInfo(rc.out.item).kit ? ` · Place it in build (${coarseRef.current ? 'hammer button' : 'B'})` : ''}`), 'item');
                  }
                }
              } else if (kw.weapon) {
                r.craftWork = null;
                // 하는 동안 가방을 열어 무기를 바꿨으면 그 자리에 다른 것(같은 종류의 다른 한 자루일 수도)이 있다.
                const k = kw.weapon, now = weaponAt(k.ref, exp.bag, r.eq);
                const same = now?.item === k.item && durabilityOf(k.item, now.wear) === k.dur && capOf(k.item, now.wear) === k.cap;
                const done = same ? repairWeapon(kw.weapon.ref, from, r.eq) : { ok: false as const, reason: L('고치던 무기가 그 자리에 없다', 'The weapon being repaired is gone') };
                if (done.ok) {
                  const w = weaponAt(kw.weapon.ref, exp.bag, r.eq)!, name = ITEMS[w.item].name;
                  sound.play('equip');
                  pushFeed(L(`${name}${objectParticle(name)} 고쳤다 · 내구도 ${durabilityOf(w.item, w.wear)}/${maxDurability(w.item)}`, `Repaired ${name} · Durability ${durabilityOf(w.item, w.wear)}/${maxDurability(w.item)}`), 'item');
                  setEquipment({ ...r.eq, wear: { ...r.eq.wear } });
                } else { pushFeed(L(`작업대: ${done.reason}`, `Workbench: ${done.reason}`), 'warn'); sound.play('deny'); }
              }
              setBag([...exp.bag]);
              setQuickUi(quickUiOf(r.quick, exp.bag, r.eq, r.torch));
              markDirty();
            }
          }
        }
        // 차에 하는 일(11단계): 움직이거나 맞거나 휘두르거나 쏘거나 차에 타면 그만둔다. 다 되면 그때 재료·연료를 옮긴다.
        const cw = run.current.carWork;
        if (cw) {
          const r = run.current, v = cw.car ? r.vehicles.find(x => x.id === cw.car) ?? null : null;
          const pump = cw.pump ? r.pumps.find(x => x.id === cw.pump) ?? null : null, wreck = cw.wreck ? r.wrecks.get(cw.wreck) : null;
          if ((cw.car && !v) || p.dead || moving || hurtNow || p.swing || p.firing > 0 || r.driving) {
            r.carWork = null;
            if (!p.dead && !r.driving) pushFeed(L(`${v ? specOf(v).name : wreck ? wreck.name : '주유기'}: 그만두었다`, `${v ? specOf(v).name : wreck ? wreck.name : 'Gas pump'}: Stopped`), 'info');
          } else if (wreck && !wreck.fuel && cw.t >= cw.total * (SIPHON.check / SIPHON.time)) {
            r.carWork = null;
            r.wrecks.finish(wreck.id);
            pushFeed(L(`${wreck.name}: 연료통이 말라 있다`, `${wreck.name}: The tank is dry`), 'info');
            markDirty();
          } else {
            cw.t += sim;
            if ((cw.noiseT -= sim) <= 0) {
              const at = v ?? pump ?? wreck ?? p;
              if (cw.kind === 'force') { cw.noiseT = NOISE.carForce.every; sound.play('force', { rate: 0.8 + Math.random() * 0.2 }); horde.noise.emit('carForce', at.x, at.z); }
              else if (cw.kind === 'siphon' || cw.kind === 'drain') { cw.noiseT = NOISE.siphon.every; sound.play('pour', { rate: 1.05 + Math.random() * 0.2 }); horde.noise.emit('siphon', at.x, at.z); }
              else if (cw.kind === 'repair' || cw.kind === 'mod') { cw.noiseT = NOISE.search.every; sound.play('build', { rate: 0.85 + Math.random() * 0.2 }); horde.noise.emit('search', at.x, at.z); }
              else if (cw.kind !== 'unlock') { cw.noiseT = 0.7; sound.play('pour', { rate: 0.9 + Math.random() * 0.2 }); }
              else cw.noiseT = 99;
            }
            if (cw.t >= cw.total) {
              r.carWork = null;
              const bag = exp.bag;
              if (cw.kind === 'unlock' && v) {
                if (unlockCar(v, bag)) { sound.play('doorOpen'); pushFeed(L(`${specOf(v).name} 문을 열었다 · 열쇠는 꽂아 두었다`, `Unlocked ${specOf(v).name} · Left the key in`), 'item'); pruneQuick(r.quick, bag, r.eq); }
              } else if (cw.kind === 'force' && v) {
                forceCar(v); sound.play('glass'); horde.noise.emit('crash', v.x, v.z, 0.7);
                pushFeed(L(`${specOf(v).name} 창을 깨고 문을 열었다 · 내구도 −${VEHICLE.forceDamage}`, `Broke a window and opened ${specOf(v).name} · Durability −${VEHICLE.forceDamage}`), 'warn');
              } else if (cw.kind === 'pour' && v) {
                const got = pourCans(v, bag, cw.n);
                pushFeed(L(`연료통을 부었다 · +${got.toFixed(1)}L (${v.fuel.toFixed(1)}/${specOf(v).maxFuel}L) · 빈 통이 남았다`, `Poured the fuel cans · +${got.toFixed(1)}L (${v.fuel.toFixed(1)}/${specOf(v).maxFuel}L) · Empty cans left`), 'item');
              } else if (cw.kind === 'pump' && v && pump) {
                const got = pumpInto(v, pump, cw.n);
                pushFeed(L(`주유기로 넣었다 · +${got.toFixed(1)}L (${v.fuel.toFixed(1)}/${specOf(v).maxFuel}L) · 주유기에 ${pump.fuel.toFixed(0)}L 남음`, `Pumped fuel · +${got.toFixed(1)}L (${v.fuel.toFixed(1)}/${specOf(v).maxFuel}L) · ${pump.fuel.toFixed(0)}L left in the pump`), 'item');
              } else if (cw.kind === 'fill' && pump) {
                const filled = fillCans(bag, pump, cw.n);
                pushFeed(filled ? L(`연료통 ${filled}통을 채웠다 · 주유기에 ${pump.fuel.toFixed(0)}L 남음`, `Filled ${filled} fuel cans · ${pump.fuel.toFixed(0)}L left in the pump`) : L('연료통을 채우지 못했다', 'Could not fill the fuel cans'), filled ? 'item' : 'warn');
              } else if (cw.kind === 'siphon' && wreck) {
                // 빼는 동안에도 가방을 열어 버릴 수 있다. 못 담았으면 차의 연료는 그대로 둔다.
                const why = siphonBlock(bag);
                if (!why && fillOne(bag)) {
                  r.wrecks.finish(wreck.id);
                  pushFeed(L(`${wreck.name}에서 연료를 뺐다 · 연료통 1`, `Siphoned fuel from ${wreck.name} · Fuel can 1`), 'item');
                } else { pushFeed(why ?? L('연료를 담지 못했다', 'Could not collect the fuel'), 'warn'); sound.play('deny'); }
              } else if (cw.kind === 'drain' && v) {
                const got = drainCans(v, bag, cw.n);
                pushFeed(got ? L(`${specOf(v).name}에서 연료를 뺐다 · 연료통 ${got} · 차에 ${v.fuel.toFixed(1)}L 남음`, `Siphoned fuel from ${specOf(v).name} · Fuel cans ${got} · ${v.fuel.toFixed(1)}L left in the car`) : L('연료를 빼지 못했다', 'Could not siphon fuel'), got ? 'item' : 'warn');
              } else if (cw.kind === 'mod' && v && cw.mod) {
                if (applyMod(v, bag, cw.mod, hasWrench(bag, r.eq.weapon) || shelter.garaged(v.x, v.z))) {
                  sound.play('build');
                  pushFeed(L(`${specOf(v).name}에 ${CAR_MOD_INFO[cw.mod].name}${objectParticle(CAR_MOD_INFO[cw.mod].name)} 달았다 · ${CAR_MOD_INFO[cw.mod].result.split(' · ')[0]}`, `Fitted ${CAR_MOD_INFO[cw.mod].name} to ${specOf(v).name} · ${CAR_MOD_INFO[cw.mod].result.split(' · ')[0]}`), 'item');
                } else { pushFeed(L('달지 못했다 · 재료나 렌치를 확인하자', 'Could not fit it · Check materials or the wrench'), 'warn'); sound.play('deny'); }
              } else if (cw.kind === 'repair' && v && cw.repair) {
                if (applyRepair(v, bag, cw.repair, hasWrench(bag, r.eq.weapon), shelter.garaged(v.x, v.z))) {
                  sound.play('build');
                  pushFeed(cw.repair === 'body' ? L(`차체를 고쳤다 · 내구도 ${Math.round((v.dur / specOf(v).maxDur) * 100)}%`, `Repaired the body · Durability ${Math.round((v.dur / specOf(v).maxDur) * 100)}%`) : cw.repair === 'engine' ? L('엔진을 고쳤다 · 이제 시동이 걸린다', 'Repaired the engine · It starts now') : L('배터리를 갈았다 · 100%', 'Replaced the battery · 100%'), 'item');
                } else { pushFeed(L('고치지 못했다 · 재료나 렌치를 확인하자', 'Could not repair · Check materials or the wrench'), 'warn'); sound.play('deny'); }
              }
              setBag([...bag]);
              markDirty();
            }
          }
        }
        hurtNow = false;

        // 자동 저장: 무언가 바뀌었으면 몇 초 뒤, 바뀐 것이 없어도 일정 시간마다. 쓰러졌으면 하지 않는다.
        if (!p.dead) {
          const sc = saveClock.current;
          sc.since += sim;
          if ((sc.dirty && sc.since >= SAVE.minGap) || sc.since >= SAVE.autoEvery) requestSaveRef.current();
        }

        // 좀비가 이따금 앓는 소리를 낸다(들리는 거리 안의 하나).
        moanT -= sim;
        if (moanT <= 0) {
          moanT = 3 + Math.random() * 4;
          const near = H.zombies.filter(z => z.state !== 'dead' && Math.hypot(z.x - p.x, z.z - p.z) < HEAR_FAR);
          const z = near[Math.floor(Math.random() * near.length)];
          if (z) zombieSound(z, z.kind === 'runner' ? 'shriekFar' : 'groan', 'groanFar');
        }

        if (p.dead) {
          const c = clock.current;
          if (c.death > 0 && (c.death -= dt) <= 0) {
            c.death = -1;
            // 가방을 보다가 쓰러졌으면 가방을 닫고 쓰러진 화면을 띄운다.
            setPanel(pn => (pn === 'bag' ? null : pn));
            setOver({ cause: p.cause || ZOMBIE_TYPES.walker.name, seconds: c.played, kills: horde.kills, searched: exp.searched(), day: dayOf(c.game) });
          }
        } else clock.current.played += dt;
      }

      // 배경 소리와 긴장 음악(33단계): 멈추거나 쓰러지면 잦아든다. 자는 동안에는 작게.
      const airLevel = AMBIENCE_GAIN[ambienceRef.current];
      if (live.current && airLevel) air.start(sound.bus('music'));
      const airOn = live.current && !p.dead && airLevel > 0, indoorsNow = run.current.indoors.active;
      if (airOn) {
        const H = indoorsNow?.horde ?? horde;
        const chasers = H.zombies.filter(z => z.state === 'chase' || z.state === 'attack' || z.state === 'breach').map(z => Math.hypot(z.x - p.x, z.z - p.z));
        mood.tension = easeTension(mood.tension, tensionOf(chasers, run.current.raids.active, p.health), dt);
        const now = { inside: !!indoorsNow, dark: light.dark, rain: weather.rain, fog: weather.fog, tension: mood.tension };
        air.update(ambientMix(now), mood.tension, airLevel * (p.asleep ? 0.4 : 1));
        const gap = pulseGap(mood.tension);
        if (gap && !p.asleep && (mood.pulse -= dt) <= 0) { mood.pulse = gap; sound.play('pulse', { channel: 'music', gain: airLevel * (0.5 + 0.5 * mood.tension) }); }
        if ((mood.ambient -= dt) <= 0) {
          const a = nextAmbient(now, Math.random);
          mood.ambient = a.wait;
          if (a.id && !p.asleep) sound.play(a.id, { channel: 'music', rate: a.rate, pan: Math.random() * 1.6 - 0.8, gain: airLevel * (1 - 0.6 * mood.tension) });
        }
        if ((mood.note -= dt) <= 0) {
          mood.note = 9 + Math.random() * 14;
          if (mood.tension < 0.15 && !p.asleep) { mood.last = nextNote(mood.last, Math.random); sound.play('note', { channel: 'music', rate: mood.last, gain: airLevel }); }
        }
      } else air.update(ambientMix({ inside: false, dark: 0, rain: 0, fog: 0, tension: 0 }), 0, 0);
      // 번개는 배경 소리를 꺼도 친다. 천둥은 배경 소리의 크기를 따른다.
      if (live.current && !p.dead && !p.asleep && weather.rain > 0.7 && (mood.thunder -= dt) <= 0) {
        const [lo, hi] = WEATHER.thunder;
        mood.thunder = lo + Math.random() * (hi - lo);
        if (!indoorsNow && !prefersReducedMotion()) scene.flash();
        if (airLevel) sound.play('thunder', { channel: 'music', delay: 0.6 + Math.random() * 1.8, rate: 0.85 + Math.random() * 0.3, pan: Math.random() * 1.2 - 0.6, gain: airLevel * (indoorsNow ? 0.5 : 1) });
      }

      // 엔진 소리(11단계): 탄 차의 시동이 걸려 있고 게임이 도는 동안만. 빠르기와 가속 페달로 높낮이를 바꾼다.
      const drv = run.current.driving;
      if (drv && drv.engine === 'running' && live.current && !p.dead) {
        engineLoop.start(drv.type === 'sedan' ? 1 : drv.type === 'suv' ? 0.85 : 0.75);
        engineLoop.update(Math.min(1, Math.abs(drv.speed) / specOf(drv).top), drv.throttle ? 1 : 0);
      } else engineLoop.stop();
      // 발전기 소리(18단계): 가까울수록 크다. 건물 안에서는 들리지 않는다.
      const humming = run.current.shelter.power(), far = humming ? Math.hypot(humming.x - p.x, humming.z - p.z) / GEN_HEAR : 1;
      if (humming && far < 1 && live.current && !p.dead && !run.current.indoors.active) { genLoop.start(1.7); genLoop.update(0.15, 0, 0.5 * (1 - far) ** 1.5); } else genLoop.stop();
      scene.setPower(humming);
      // 구조 헬기(37단계): 태우고 떠나는 동안에는 세상이 멈춰도 헬기는 난다.
      const sos = run.current.rescue, away = escapeRef.current;
      if (away) gone.current += dt;
      const flying = away && !away.shown, heliAt = sos.height;
      if (((live.current && !p.dead && !run.current.indoors.active && sos.mark(horde.bossesDown)?.heli) || flying) && (rotorT -= dt) <= 0) {
        rotorT = 1;
        const { pad } = RESCUE, up = flying ? gone.current / 6 : sos.state === 'landed' ? 0.45 : Math.max(0.1, (RESCUE.hold - sos.t) / RESCUE.lead);
        const gain = Math.max(0, 1 - Math.hypot(pad.x - p.x, pad.z - p.z) / HEAR_HELI) * (1 - Math.min(0.9, up));
        if (gain > 0.03) sound.play('rotor', { gain, pan: panOf(pad.x, pad.z) });
      }
      rescueView.heli = away ? null : heliAt; rescueView.gone = away ? Math.max(0.01, gone.current) : 0;
      rescueView.smoke = !away && !!sos.mark(horde.bossesDown)?.heli;
      rescueView.focus = onScreen.current === 'play' && live.current && !p.dead && !run.current.driving && rescueTargetRef.current(p) === 'radio';
      scene.setRescue(rescueView, !!away);

      // 손 닿는 곳: 바닥 고리와 화면 안내. 안내는 바뀔 때만 React로 올리고, 진행 막대는 직접 늘인다.
      const using = run.current.using, { shelter } = run.current, rp = run.current.repair, b = build.current;
      scene.syncStructures(shelter.structures, shelter.version, shelter.now);
      for (const s of shelter.turrets()) { const v = guards.view(s.id); if (v) scene.setTurret(s.id, v); }
      scene.syncGround(exp);
      const drop = run.current.supply.now(clock.current.game);
      // 우두머리(36단계): 예고를 바닥에 그리고, 싸우는 동안 체력 막대를 띄운다.
      const chief = run.current.indoors.active || player.current.dead ? undefined : run.current.horde.boss(player.current.x, player.current.z), tele = chief ? telegraphOf(chief) : null;
      if (tele?.kind === 'lane') tele.length = laneReach(tele, grid);
      scene.setTelegraph(tele);
      const fighting = !!chief && Math.hypot(chief.x - player.current.x, chief.z - player.current.z) < BOSS.barDist && (!!chief.boss!.act || chief.state === 'chase' || chief.state === 'attack' || chief.state === 'breach');
      bossBar.current?.update(fighting ? { name: nameOf(chief), ratio: chief.health / bossDef(chief.boss!.id).health, weak: chief.boss!.weak > 1 } : null);
      scene.setSupply(drop, !!drop && drop.phase === 'down' && exp.status(supplyId(drop.plan.day)) === 'empty', run.current.supply.dir);
      exp.mount = mount;
      exp.hover = aim ? { x: aim.x, z: aim.z } : null;
      // 6단계: 건설 모드·탑 위에서는 뒤질 곳을 고르지 않는다. 구조물(고치기·열기·오르기)이 더 가까우면 그것을.
      const dw = run.current.doorWork, inNow = run.current.indoors.active;
      const cw = run.current.carWork, kw = run.current.craftWork;
      const free = live.current && !exp.search && !using && !rp && !p.dead && !b.on && !p.asleep && !dw && !run.current.trans && !run.current.driving && !cw && !kw;
      // 7단계: 침대에 손이 닿으면(뒤질 곳이 없을 때) 잠자기를 안내한다.
      const bed = free && !p.perch && atBed(p, inNow) && !exp.offer(p.x, p.z);
      // 37단계: 무전기와 헬기.
      const sosT = free && !bed ? rescueTargetRef.current(p) : null;
      // 24단계: 쉘터 안의 상한 창(F)과 현관문(R).
      const gapT = free && inNow && !bed ? windowTargetRef.current(p) : null, gapDoor = free && inNow && !bed && !gapT ? inNow.mendTarget(p.x, p.z, true)?.door ?? null : null;
      const acted = free && !inNow && !p.perch && !bed && !sosT ? structureTargetRef.current(p) : null;
      // 9단계: 문(뒤질 곳보다 가까우면).
      const door = free && !p.perch && !bed && !sosT && !acted && !gapT ? doorTargetRef.current(p) : null;
      // 11단계: 차(뒤질 곳보다 가까우면), 주유기(빈 통 채우기, 뒤질 곳이 없을 때).
      const carT = free && !inNow && !p.perch && !bed && !sosT && !acted && !door ? carTargetRef.current(p) : null;
      const pumpT = free && !inNow && !p.perch && !bed && !sosT && !acted && !door && !carT && !exp.offer(p.x, p.z) ? pumpNear(run.current.pumps, p.x, p.z, PUMP_REACH) : null;
      // 18단계: 기다려야 하는 시설은 다른 할 일이 하나도 없을 때만 안내한다(interact와 같은 순서).
      const wreckT = free && !inNow && !p.perch && !bed && !sosT && !acted && !door && !carT && !pumpT ? wreckTargetRef.current(p) : null;
      // 줍기는 F가 하는 차례와 같게 주유기·버려진 차 다음이다(버린 것·들어가지 않는 것은 그 둘에 양보한다).
      const target = free && !p.perch && !acted && !bed && !sosT && !gapT && !door && !carT && !pumpT && !wreckT ? exp.target(p.x, p.z) : null;
      const st = acted ?? (free && !inNow && !p.perch && !bed && !sosT && !door && !carT && !pumpT && !target && !wreckT ? idleTargetRef.current(p) : null);
      // 19단계: 버려진 차(주유기 다음, 기다리는 시설보다 먼저).
      const busy = exp.search;
      const repairing = rp ? shelter.get(rp.id) ?? null : null;
      scene.setLootFocus(onScreen.current === 'play' ? (busy?.loot.id ?? target?.loot.id ?? null) : null);
      if (!b.on) scene.setStructureFocus(onScreen.current === 'play' ? (repairing?.id ?? st?.s.id ?? null) : null);
      /** 바닥의 것(27단계): 이름과 수, 손 닿는 다른 것의 수. 가방에 자리가 없으면 그렇다고 먼저 알린다. */
      const pickupPrompt = (l: Lootable): Prompt => {
        const items = exp.itemsOf(l.id), more = exp.reachable(p.x, p.z) - 1;
        return {
          name: items.length === 1 ? `${l.own ? L('내려놓은 ', 'Dropped ') : ''}${stackText(items[0])}` : l.name, action: 'pickup', busy: false,
          detail: !exp.takes(items) ? L('가방이 가득 찼다', 'Bag is full') : more > 0 ? L(`둘레에 ${more}개 더`, `${more} more nearby`) : undefined,
        };
      };
      const structurePrompt = (s: Structure, action: PromptAction, isBusy: boolean, alt: 'repair' | 'refuel' | null): Prompt => {
        const info = STRUCTURES[s.kind], plan = repairPlan(s);
        const cost = plan.kind === 'full' ? '' : costText(plan.cost);
        const hp = L(`내구도 ${Math.ceil(s.hp)}/${info.maxHp}`, `Durability ${Math.ceil(s.hp)}/${info.maxHp}`);
        const stored = s.items ? s.items.reduce((n, x) => n + (x?.n ?? 0), 0) : 0;
        const detail = action === 'rebuild' ? L(`${cost}${stored ? ` · 안에 ${stored}개` : ''}`, `${cost}${stored ? ` · ${stored} inside` : ''}`)
          : action === 'open' ? L(`${s.items!.filter(Boolean).length}/${s.items!.length}칸 · ${hp}`, `${s.items!.filter(Boolean).length}/${s.items!.length} slots · ${hp}`)
          : action === 'climb' ? hp : action === 'craft' ? L(`무기 수리·붕대·방어물 · ${hp}`, `Weapon repair, bandages, defenses · ${hp}`)
          : s.fac && isFacility(s.kind) && action !== 'repair' ? facilityNote(s, shelter) : `${hp} · ${cost}`;
        return { name: info.name, action, busy: isBusy, detail, alt: alt === 'refuel' ? L('주유 · 연료통 1', 'Refuel · Fuel can 1') : alt && plan.kind === 'repair' ? L(`수리 · ${cost}`, `Repair · ${cost}`) : undefined, altLabel: alt === 'refuel' ? L('주유', 'Refuel') : undefined };
      };
      const radioDetail = () => {
        const no = sos.blocked(horde.bossesDown, exp.bag);
        return no && 'bosses' in no ? L(`우두머리 ${no.bosses.length}마리가 남아 헬기가 오지 못한다`, `${no.bosses.length} bosses remain, no helicopter can come`) : L(`3분 버티기${sos.cost.length ? ` · ${costText(sos.cost)}` : ''}`, `Hold out 3 minutes${sos.cost.length ? ` · ${costText(sos.cost)}` : ''}`);
      };
      const gapPrompt = (d: DoorRuntime): Prompt => {
        const plan = inNow!.mendPlan(d);
        return { name: d.def.name, action: plan.kind === 'rebuild' ? 'rebuild' : 'repair', busy: false, detail: L(`내구도 ${Math.ceil(d.hp)}/${d.def.hp}${plan.kind === 'full' ? '' : ` · ${costText(plan.cost)}`}`, `Durability ${Math.ceil(d.hp)}/${d.def.hp}${plan.kind === 'full' ? '' : ` · ${costText(plan.cost)}`}`) };
      };
      const doorPrompt = (t: DoorTarget): Prompt => {
        const d = t.door, k = d.def.key;
        const action: PromptAction = t.action === 'open' ? 'doorOpen' : t.action === 'close' ? 'doorClose' : t.action;
        const detail = t.action === 'locked' && k ? L(`${ITEMS[k].name} 필요`, `Needs ${ITEMS[k].name}`) : t.action === 'unlock' && k ? L(`${ITEMS[k].name} 사용`, `Uses ${ITEMS[k].name}`)
          : t.action === 'force' ? L('근접 무기 · 소리가 크다', 'Melee weapon · Loud') : t.action === 'enter' ? (d.state === 'broken' ? (t.it.def.home ? L('문이 부서져 있다 · 안에서 고친다', 'Door is broken · Repair it from inside') : L('문이 부서져 있다', 'Door is broken')) : t.it.def.home ? L(`내구도 ${Math.ceil(d.hp)}/${d.def.hp}`, `Durability ${Math.ceil(d.hp)}/${d.def.hp}`) : t.it.safe ? L('정리한 곳 · 안에 좀비가 없다', 'Cleared · No zombies inside') : !t.it.populated && light.dark > 0.5 ? L('밤이라 안이 더 위험하다', 'More dangerous inside at night') : !t.it.populated && t.it.def.place ? L(`위험 ${t.it.def.place.riskLabel} · ${t.it.def.place.reward}`, `Risk ${t.it.def.place.riskLabel} · ${t.it.def.place.reward}`) : undefined)
          : t.action === 'exit' ? L('바깥으로', 'To the outside') : undefined;
        const mend = !t.outside && d === gapDoor ? t.it.mendPlan(d) : null;
        return {
          name: t.outside && !t.it.def.home ? `${t.it.def.name} · ${d.def.name}` : d.def.name, action, busy: false, detail: mend ? L(`내구도 ${Math.ceil(d.hp)}/${d.def.hp}`, `Durability ${Math.ceil(d.hp)}/${d.def.hp}`) : detail,
          alt: mend && mend.kind !== 'full' ? L(`${mend.kind === 'rebuild' ? '다시 막기' : '수리'} · ${costText(mend.cost)}`, `${mend.kind === 'rebuild' ? 'Block again' : 'Repair'} · ${costText(mend.cost)}`) : undefined,
        };
      };
      const dwDoor = dw ? run.current.indoors.get(dw.building).doors.get(dw.door) ?? run.current.indoors.get(dw.building).windows.get(dw.door) ?? null : null;
      const carPrompt = (v: Vehicle): Prompt => {
        const s = specOf(v), a = carAction(v, exp.bag, run.current.eq.weapon);
        const action: PromptAction = a === 'board' ? 'board' : a === 'unlock' ? 'carUnlock' : a === 'force' ? 'carForce' : 'carLocked';
        const state = L(`연료 ${v.fuel.toFixed(0)}/${s.maxFuel}L · 내구도 ${Math.round((v.dur / s.maxDur) * 100)}%`, `Fuel ${v.fuel.toFixed(0)}/${s.maxFuel}L · Durability ${Math.round((v.dur / s.maxDur) * 100)}%`);
        const detail = a === 'board' ? state : a === 'unlock' ? L(`${ITEMS[v.lock!].name} 사용`, `Uses ${ITEMS[v.lock!].name}`) : a === 'force' ? L('쇠지렛대 · 창이 깨지고 소리가 난다', 'Crowbar · Breaks a window, makes noise') : L(`${ITEMS[v.lock!].name} 필요`, `Needs ${ITEMS[v.lock!].name}`);
        return { name: `${s.name} · ${carPlace(v)}`, action, busy: false, detail, alt: v.lock ? undefined : L('차량 메뉴 · 트렁크·수리·개조·주유', 'Vehicle menu · Trunk, repair, mods, refuel'), altLabel: L('차량', 'Vehicle'), altKey: 'T' };
      };
      const cwCar = cw?.car ? run.current.vehicles.find(x => x.id === cw.car) ?? null : null;
      const key = kw ? `kw:${kw.bench}:${kw.verb}:${kw.left}` : cw ? `cw:${cw.car ?? cw.wreck}:${cw.kind}:${cw.n}` : dw ? `dw:${dw.building}:${dw.door}:${dw.kind}` : using ? `u:${using.item}` : busy ? `b:${busy.loot.id}:${busy.action}` : repairing ? `r:${repairing.id}:${rp!.kind}`
        : p.perch && !p.dead && live.current ? 'perch' : bed ? `bed:${fatigueLevel(p.fatigue)}:${Math.ceil(p.fatigue / 5)}` : st ? `s:${st.s.id}:${st.action}:${facilityNote(st.s, shelter)}:${Math.ceil(st.s.hp)}:${st.alt}:${countItem(exp.bag, 'planks')}:${countItem(exp.bag, 'scrap')}:${st.s.items?.filter(Boolean).length ?? 0}`
        : sosT ? `sos:${sosT}:${sosT === 'radio' ? radioDetail() : ''}`
        : gapT ? `g:${gapT.def.id}:${Math.ceil(gapT.hp)}`
        : door ? `d:${door.it.def.id}:${door.door.def.id}:${door.action}:${door.door.state}:${door.it.def.home ? Math.ceil(door.door.hp) : ''}:${door.it.populated}:${door.it.safe}:${light.dark > 0.5}`
        : carT ? `c:${carT.v.id}:${carAction(carT.v, exp.bag, run.current.eq.weapon)}:${Math.round(carT.v.fuel)}:${Math.round(carT.v.dur)}`
        : pumpT ? `p:${pumpT.id}:${Math.round(pumpT.fuel)}:${countItem(exp.bag, 'emptyCan')}`
        : wreckT ? `w:${wreckT.id}:${countItem(exp.bag, 'emptyCan')}`
        : target ? `t:${target.loot.id}:${target.action}:${target.action === 'pickup' ? `${exp.reachable(p.x, p.z)}:${exp.itemsOf(target.loot.id)[0]?.n}:${exp.takes(exp.itemsOf(target.loot.id))}` : ''}` : '';
      if (key !== lastPrompt) {
        lastPrompt = key;
        setPrompt(kw ? { name: STRUCTURES.workbench.name, action: 'craft', busy: true, verb: kw.verb, detail: kw.left > 1 ? L(`${kw.left}개 남음`, `${kw.left} left`) : undefined }
          : cw ? { name: cwCar ? specOf(cwCar).name : (cw.wreck && run.current.wrecks.get(cw.wreck)?.name) || L('주유기', 'Gas pump'), action: 'carWork', busy: true, verb: cw.verb }
          : dw && dwDoor ? dw.kind === 'mend' ? { name: dwDoor.def.name, action: 'repair', busy: true } : { name: dwDoor.def.name, action: dw.kind, busy: true, verb: dw.kind === 'force' ? L('사슬을 끊는', 'Breaking the chain') : L('열쇠로 여는', 'Unlocking') }
          : using ? { name: ITEMS[using.item].name, action: 'use', busy: true, verb: itemInfo(using.item).use?.verb, alt: L('그만두기', 'Stop'), altKey: 'F' }
          : busy ? { name: busy.loot.name, action: busy.action, busy: true }
          : repairing ? structurePrompt(repairing, rp!.kind, true, null)
          : key === 'perch' ? { name: STRUCTURES.watchtower.name, action: 'descend', busy: false }
          : bed ? { name: inNow?.def.home?.bed.name ?? BED.name, action: 'sleep', busy: false, detail: L(`피로 ${Math.ceil(p.fatigue)} · ${FATIGUE_LABEL[fatigueLevel(p.fatigue)]}`, `Fatigue ${Math.ceil(p.fatigue)} · ${FATIGUE_LABEL[fatigueLevel(p.fatigue)]}`) }
          : sosT ? sosT === 'heli' ? { name: L('구조 헬기', 'Rescue helicopter'), action: 'escape', busy: false, detail: L('이 땅을 떠난다', 'Leave this land') } : { name: L('비상 무전기', 'Emergency radio'), action: 'radio', busy: false, detail: radioDetail() }
          : st ? structurePrompt(st.s, st.action, false, st.alt)
          : gapT ? gapPrompt(gapT)
          : door ? doorPrompt(door)
          : carT ? carPrompt(carT.v)
          : pumpT ? { name: L('주유기', 'Gas pump'), action: 'fill', busy: false, detail: L(`빈 연료통 ${countItem(exp.bag, 'emptyCan')}개 · 남은 휘발유 ${pumpT.fuel.toFixed(0)}L`, `Empty fuel cans ${countItem(exp.bag, 'emptyCan')} · ${pumpT.fuel.toFixed(0)}L of gas left`) }
          : wreckT ? { name: wreckT.name, action: 'siphon', busy: false, detail: L(`호스 · 빈 연료통 ${countItem(exp.bag, 'emptyCan')}개`, `Hose · Empty fuel cans ${countItem(exp.bag, 'emptyCan')}`) }
          : target ? target.action === 'pickup' ? pickupPrompt(target.loot) : { name: target.loot.name, action: target.action, busy: false } : null);
      }
      const doing = kw ?? cw ?? dw ?? using ?? busy ?? rp;
      if (doing) cast.current?.set(doing.t, doing.total);

      // 총을 든 모습(8단계)과 휴대폰 조준선(끌어서 정한 방향 앞의 바닥 표시).
      const arm = run.current.arm, heldGun = gunOf(run.current.eq);
      const ta = touchAim.current;
      const touchReach = shownSight ? OPTICS[shownSight].ahead + 3 : Math.min(7, (heldGun?.range ?? 0) * 0.6);
      const shownAim = b.on || toss.current.item ? null : aim ?? (ta !== null && heldGun ? { x: p.x + Math.sin(ta) * touchReach, z: p.z + Math.cos(ta) * touchReach } : null);
      if (shownSight === 'scope4' && scopeRing.current) {
        const at = pt ?? (shownAim && scene.toScreen(shownAim.x, shownAim.z)) ?? { x: scene.size.w / 2, y: scene.size.h / 2 };
        scopeRing.current.style.setProperty('--dz-sx', `${at.x.toFixed(0)}px`);
        scopeRing.current.style.setProperty('--dz-sy', `${at.y.toFixed(0)}px`);
      }
      if (!toss.current.item) scene.setThrowAim(null);
      scene.syncDoors(run.current.indoors);
      scene.render(p, shownAim, dt, inNow ? inNow.horde.zombies : horde.zombies, b.on, { gun: heldGun?.id ?? null, kick: arm.kick, reload: arm.reload ? arm.reload.t / arm.reload.total : -1, draw: run.current.draw, treat: !!using, toss: { ready: !!toss.current.item, since: toss.current.since } });
      if (reloadBar.current) reloadBar.current.style.transform = `scaleX(${arm.reload ? Math.min(1, arm.reload.t / arm.reload.total) : 0})`;
      // 출구 안내: 건물 안에서 출입문이 화면 밖(가장자리 여백 안쪽이 아님)이면 가장자리에 그쪽 화살표와 "출구"를 띄운다.
      const hint = exitHint.current;
      if (hint) {
        const ex = inNow && live.current ? scene.exitPoint() : null;
        const { w: sw, h: sh } = scene.size;
        let shown = false;
        if (ex && sw && sh) {
          // 문이 화면 안(가장자리 48px 안쪽)이면 문 위 표지가 보이니 띄우지 않는다. 띄울 자리는 edgeSpot(위는 상태판,
          // 아래는 빠른 칸·터치 버튼을 피한다).
          const sp = scene.toScreen(ex.x, ex.z), edge = 48;
          if (sp.x < edge || sp.x > sw - edge || sp.y < edge || sp.y > sh - edge) {
            // 화면 가운데에서 출구 쪽으로 그은 선이 여백 안쪽 상자의 가장자리와 만나는 곳.
            const dx = sp.x - sw / 2, dy = sp.y - sh / 2, at = edgeSpot(sw, sh, dx, dy);
            hint.style.transform = `translate(${at.x}px, ${at.y}px)`;
            hint.style.setProperty('--dz-exit-turn', `${Math.atan2(dy, dx)}rad`);
            shown = true;
          }
        }
        if (hint.dataset.on !== String(shown)) hint.dataset.on = String(shown);
      }
      // 랜드마크 안내(14단계): 바깥에 있을 때, 들어가 본 구역의 랜드마크가 30m 넘게 떨어져 있으면 가장자리에 띄운다.
      {
        const { w: sw, h: sh } = scene.size;
        const now = performance.now(), avoid = markAvoid.current;
        if (now - avoid.at > 500 || now < avoid.at) {
          avoid.at = now;
          const root = stage.current?.getBoundingClientRect();
          avoid.boxes = root ? [...document.querySelectorAll(MARK_GUARDS)].map(el => el.getBoundingClientRect()).filter(r => r.width > 0).map(r => {
            return { left: r.left - root.left, top: r.top - root.top, right: r.right - root.left, bottom: r.bottom - root.top };
          }) : [];
        }
        const marks = !inNow && live.current ? landmarkHints(p.x, p.z, districtsSeen.current, (x, z) => scene.toScreen(x, z), sw, sh, avoid.boxes) : [];
        markHints.current.forEach((el, i) => {
          if (!el) return;
          const m = marks[i];
          if (m) {
            el.style.transform = `translate(${m.x}px, ${m.y}px) translate(${-100 * m.shift}%, -50%)`;
            el.style.setProperty('--dz-mark-turn', `${m.turn}rad`);
            const label = `${m.name} ${hintDistance(m.dist)}`;
            const text = el.lastElementChild as HTMLElement | null;
            if (text && text.textContent !== label) text.textContent = label;
          }
          const on = String(!!m);
          if (el.dataset.on !== on) el.dataset.on = on;
        });
      }
      // 나침반(28단계): 바라보는 쪽과 쉘터·목적지. 건물 안은 좌표가 따로라 방위만 보인다.
      const goalAt = markRef.current;
      if (goalAt && !inNow && live.current && Math.hypot(goalAt.x - p.x, goalAt.z - p.z) < MARK_NEAR) { markRef.current = null; setMark(null); pushFeedRef.current(L('찍어 둔 곳에 왔다', 'Reached your marked spot'), 'info'); }
      if (compass.current) {
        const at: CompassMark[] = [];
        if (!inNow) {
          const home = Math.hypot(SHELTER_CENTER.x - p.x, SHELTER_CENTER.z - p.z), to = markRef.current, box = supplyAt();
          if (home > 20) at.push({ id: 'home', bearing: bearingTo(p.x, p.z, SHELTER_CENTER.x, SHELTER_CENTER.z), dist: home });
          if (box) at.push({ id: 'supply', bearing: bearingTo(p.x, p.z, box.x, box.z), dist: Math.hypot(box.x - p.x, box.z - p.z) });
          const sos = run.current.rescue.mark(run.current.horde.bossesDown);
          if (sos) at.push({ id: 'rescue', bearing: bearingTo(p.x, p.z, sos.x, sos.z), dist: Math.hypot(sos.x - p.x, sos.z - p.z) });
          if (to) at.push({ id: 'mark', bearing: bearingTo(p.x, p.z, to.x, to.z), dist: Math.hypot(to.x - p.x, to.z - p.z) });
        }
        compass.current.update(p.facing, at, dt);
      }
      // 잠 진행 막대(7단계): 잠든 시각부터 깰 시각까지.
      const slp = run.current.sleep;
      if (slp && sleepBar.current) sleepBar.current.style.transform = `scaleX(${Math.min(1, Math.max(0, (clock.current.game - slp.from) / Math.max(1, slp.until - slp.from)))})`;
      el.dataset.x = p.x.toFixed(2);
      el.dataset.z = p.z.toFixed(2);
      el.dataset.facing = p.facing.toFixed(2);

      // 미니맵: 매 프레임 돌려 붙이기만 한다(바닥 그림과 안개는 미리 그려 둔다).
      const c = mini.current;
      if (c && painter && onScreen.current === 'play') {
        const size = sizeOf(c).w, dpr = canvasScale(), px = Math.round(size * dpr);
        if (px > 0) {
          if (c.width !== px) { c.width = px; c.height = px; }
          const ctx = c.getContext('2d');
          // 감시탑 위에서는 두 배 넓게, 살피는 반지름 안의 좀비를 붉은 점으로(6단계).
          // 9단계: 건물 안이면 그 건물의 평면도.
          if (ctx) { if (inNow) drawInterior(ctx, size, dpr, inNow, exp, p, false); else painter.draw(ctx, size, dpr, p, MAP.miniRadius * (p.perch ? 2 : 1), p, false, mapExtras(p)); }
        }
      }

      // 성능 표시(13단계 ?perf): 0.5초마다 글자만 바꾼다. 잴 수 없는 값은 적지 않는다.
      perfTime += dt;
      if (perfTime > 0.5 && perfBox.current) {
        perfTime = 0;
        const t = perfText(scene.perfStats()), [main, more] = perfBox.current.children;
        if (main) main.textContent = t.main;
        if (more) more.textContent = t.more;
      }

      // HUD는 0.1초마다, 바뀐 것이 있을 때만 React로 올린다(매 프레임 다시 그리지 않게).
      hudTime += dt;
      if (hudTime > 0.1) {
        hudTime = 0;
        if (bagShown.current || coarseRef.current) refreshNearRef.current();
        const zone = zoneAt(p.x, p.z);
        // 개발 서버에서만(운영 빌드에서는 코드째 빠진다): 자동 확인 스크립트가 읽는 살아 있는 수와
        // 가장 가까운 좀비의 종류·상태·거리·체력, 그 좀비의 화면 위치.
        const hereNow = run.current.indoors.active;
        // 건물 안: 새로 들어선 방을 들른 곳으로 적는다(지도가 그 방을 밝힌다).
        if (hereNow && live.current && hereNow.visit(p.x, p.z)) markDirty();
        if (import.meta.env.DEV) {
          const alive = (hereNow ? hereNow.horde : horde).alive();
          // 9단계: 건물 안(건물 ID와 방), 들어간 건물의 문 상태, 장면의 컷어웨이·덮개.
          el.dataset.indoor = hereNow ? `${hereNow.def.id} ${zone}` : '';
          el.dataset.doors = hereNow ? [...hereNow.doors.values()].map(d => `${d.def.id}:${d.state}:${Math.ceil(d.hp)}`).join(' ') : '';
          el.dataset.zombies = String(alive.length);
          const nearest = alive.reduce<Zombie | null>((b, z) => (!b || Math.hypot(z.x - p.x, z.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? z : b), null);
          el.dataset.near = nearest ? `${nearest.kind} ${nearest.state} ${Math.hypot(nearest.x - p.x, nearest.z - p.z).toFixed(1)} ${nearest.health}` : '';
          if (nearest) { const sp = scene.toScreen(nearest.x, nearest.z); el.dataset.nearPx = `${Math.round(sp.x)} ${Math.round(sp.y)}`; }
          // 4단계: 허기·갈증·체력·스태미나·방어 비율(소수 둘째 자리까지). 멈춤 동안 줄지 않는지 본다.
          el.dataset.vitals = `${p.hunger.toFixed(2)} ${p.thirst.toFixed(2)} ${p.health.toFixed(2)} ${p.stamina.toFixed(2)} ${p.armor} ${p.fatigue.toFixed(2)}`;
          // 7단계: 게임 시계(분)와 밤 습격 상태, 자는 중인지.
          el.dataset.clock = clock.current.game.toFixed(2);
          el.dataset.raid = `${run.current.raids.plan.state} ${run.current.raids.plan.night} ${Math.round(run.current.raids.plan.at)}`;
          el.dataset.asleep = p.asleep ? '1' : '0';
          // 10단계: 지금 지역과 그리는 칸(보이는 칸/전체), 바깥이 보이는가, 안개 배율.
          { const r = scene.renderStats(); el.dataset.region = `${regionAt(p.x, p.z)?.id ?? ''}`; el.dataset.render = `${r.shown}/${r.total} ${r.outdoor ? 'out' : 'in'} ${r.fog}`; }
          // 자동 확인 스크립트가 수치를 바꾸고 아이템을 넣어 볼 수 있게 붙인다(운영 빌드에는 없다).
          // 5단계: 저장소(store)와 게임 시간(clock)도 붙여 저장·이어하기를 확인한다.
          // 6단계: 건설 모드 상태(build)와 화면 좌표 변환(scene)도 붙여 미리보기 자리·판정을 마우스로 확인한다.
          // 7단계: 잠(wake)과 습격도 스크립트가 부를 수 있게 붙인다.
          // 8단계: 퀵슬롯 고르기·재장전도 붙이고, 든 총의 탄창·예비 탄·재장전 중인지를 적는다.
          // 10단계: 소식 줄·가운데 알림을 바로 띄워 휴대폰에서 퀵슬롯·조작 버튼과 겹치지 않는지 본다.
          (window as unknown as { __dz?: unknown }).__dz = { player: p, run: run.current, setBag, indoors: run.current.indoors, interior: () => scene.interiorDebug(), store: store.current, clock: clock.current, visited: visited.current, build: build.current, scene, wake: wakeRef.current, selectQuick: selectQuickRef.current, reload: reloadRef.current, notify: (text: string, tone: FeedLine['tone'] = 'info') => pushFeedRef.current(text, tone), toast: (label: string, text: string) => showToastRef.current(label, text), leaveCar: () => leaveCarRef.current(), toggleEngine: () => toggleEngineRef.current(), honk: () => honkRef.current() };
          const hg = gunOf(eq);
          el.dataset.gun = hg ? `${hg.id} ${eq.wear.mag ?? 0} ${countItem(exp.bag, hg.ammo)} ${run.current.arm.reload ? 1 : 0}` : '';
          el.dataset.weapon = `${eq.weapon ?? 'fists'} ${eq.wear.dur ?? '-'}`;
          el.dataset.structures = run.current.shelter.structures.map(s => `${s.id}:${s.kind}:${Math.ceil(s.hp)}`).join(' ');
          // 11단계: 탄 차(id 속력 연료 내구도 배터리 엔진 기어)와 그린 차 수.
          const dv = run.current.driving;
          el.dataset.car = dv ? `${dv.id} ${dv.speed.toFixed(2)} ${dv.fuel.toFixed(2)} ${dv.dur.toFixed(1)} ${dv.battery.toFixed(0)} ${dv.engine} ${dv.gear}` : '';
          { const vs = scene.vehicleStats(); el.dataset.cars = `${vs.shown}/${vs.built}`; }
        }
        // 감시탑 위: 살피는 반지름 안의 좀비 수와 가장 가까운 거리(6단계).
        if (p.perch) {
          const r = BUILD.watchRadius;
          let count = 0, raiders = 0, nearest = Infinity;
          for (const z of horde.alive()) {
            const d = Math.hypot(z.x - p.x, z.z - p.z);
            if (d > r) continue;
            count++; if (z.raider) raiders++;
            nearest = Math.min(nearest, d);
          }
          const next: Watch = { count, raiders, nearest: count ? Math.round(nearest) : null };
          setWatch(w => (w && w.count === next.count && w.raiders === next.raiders && w.nearest === next.nearest ? w : next));
        }
        if (live.current && !p.dead) {
          if (!hereNow && exp.explore(p.x, p.z)) painter?.refreshFog();
          if (EXPLORE_ZONES.includes(zone) && !visited.current.has(zone)) {
            visited.current.add(zone);
            setVisitedList([...visited.current]);
            markDirty();
            const unlocked = [...recordsRef.current.reportProgress('zones', visited.current.size), ...(zone === TOWER_ZONE ? recordsRef.current.reportProgress('tower', 1) : [])];
            if (unlocked.length) showToastRef.current(L('업적 달성', 'Achievement unlocked'), unlocked.map(u => u.title).join(' · '));
          }
          // 10단계: 새 지역에 처음 들어섰다. 위험도와 한 줄 안내를 띄우고 들른 지역으로 적는다(세이브).
          const reg = hereNow ? null : regionAt(p.x, p.z);
          // 지역마다 안개(시야): 캠핑장 숲·연구시설은 좁다. 건물 안이면 장면이 따로 맞춘다.
          // 날씨 안개가 끼었으면 지역 안개를 겹치지 않는다(눈앞까지 하얘지지 않게).
          if (!hereNow) scene.setFogScale(1 - (1 - (reg?.fog ?? 1)) * (1 - weatherAt(run.current.seed, clock.current.game).fog));
          if (reg && !regionsSeen.current.has(reg.id)) {
            regionsSeen.current.add(reg.id);
            setRegionList([...regionsSeen.current]);
            markDirty();
            showToastRef.current(L(`새 지역 · 위험 ${reg.riskLabel}`, `New region · Risk ${reg.riskLabel}`), reg.name);
            pushFeedRef.current(reg.intro, reg.risk >= 4 ? 'danger' : reg.risk >= 3 ? 'warn' : 'info');
          }
          // 14단계: 새 구역에 처음 들어섰다(지역과 같은 알림).
          const dist = hereNow || reg ? null : districtAt(p.x, p.z);
          if (dist && !districtsSeen.current.has(dist.id)) {
            districtsSeen.current.add(dist.id);
            markDirty();
            showToastRef.current(L(`새 구역 · 위험 ${dist.riskLabel}`, `New district · Risk ${dist.riskLabel}`), dist.name);
            pushFeedRef.current(dist.intro, dist.risk >= 4 ? 'danger' : dist.risk >= 3 ? 'warn' : 'info');
          }
        }
        // 탄 동안의 계기판(11단계).
        const dvh = run.current.driving, nextCar = dvh ? carHudOf(dvh, lowFuel(dvh)) : null;
        setCarHud(c => (sameCarHud(c, nextCar) ? c : nextCar));
        const next = hudOf(p, eq, zone, torch, exp.bag, run.current.using);
        if (!last || (Object.keys(next) as (keyof Hud)[]).some(k => next[k] !== last![k])) { last = next; setHud(next); }
        // 할 일 안내(26단계): 보이던 일을 마쳤으면 소식 줄로 알리고 다음 것으로 바꾼다.
        const gs: GoalState = { searched: exp.searched(), walls: run.current.shelter.walls(), stage: run.current.shelter.stage(), regions: regionsSeen.current.size, bosses: run.current.horde.bossesDown.size, rescue: run.current.rescue.state, clock: clock.current.game, raid: run.current.raids.plan.state };
        const was = goalShown.current, nextGoal = goalOf(gs, coarseRef.current, padOnRef.current);
        if (guideRef.current && was && was.id !== nextGoal?.id && goalDone(was.id, gs)) pushFeedRef.current(L(`할 일 끝 · ${was.title}`, `Goal done · ${was.title}`), 'item');
        goalShown.current = nextGoal;
        setGoal(g => (sameGoal(g, nextGoal) ? g : nextGoal));
        // 퀵슬롯·총(8단계): 다 떨어진 칸을 비우고, 바뀐 것이 있을 때만 올린다.
        if (pruneQuick(run.current.quick, exp.bag, eq)) markDirty();
        const nq = quickUiOf(run.current.quick, exp.bag, eq, torch);
        setQuickUi(q => (sameQuick(q, nq) ? q : nq));
        const ng = gunUiOf(eq, exp.bag, !!run.current.arm.reload);
        setGunUi(g => (sameGun(g, ng) ? g : ng));
        // 휘두르고 쏘는 동안 닳는 내구도와 탄창도 화면(든 무기 칸·가방의 장비 칸)에 따라오게 한다.
        setEquipment(q => (q.weapon === eq.weapon && q.wear.dur === eq.wear.dur && q.wear.mag === eq.wear.mag ? q : { ...eq, wear: { ...eq.wear } }));
        // 시계 칩(7단계): 분이 바뀔 때만 올린다.
        const nextSky = skyOf(run.current.seed, clock.current.game, run.current.raids, run.current.raids.plan.state === 'active' ? raidersLeft() : 0, run.current.rescue);
        setSky(k => (k.day === nextSky.day && k.time === nextSky.time && k.phase === nextSky.phase && k.weather === nextSky.weather && k.raid === nextSky.raid && k.raidTone === nextSky.raidTone ? k : nextSky));
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); window.clearTimeout(thumbs); engineLoop.stop(); genLoop.stop(); air.stop(); sceneRef.current = null; scene.dispose(); el.remove(); };
    };
    void (async () => {
      let shown = 0;
      try {
        for (const p of made.build()) {
          const pct = Math.floor(p * 100);
          if (pct !== shown) { shown = pct; setBuilt(pct / 100); }
          await breathe();
          if (left) return;
        }
      } catch { if (!left) { left = true; made.dispose(); failed(); } return; }
      // 프레임 고리를 꾸리다 실패해도 준비 중에 멈춰 있지 않게 오류 화면으로 보낸다.
      try { stop = begin(made); } catch { left = true; sceneRef.current = null; made.dispose(); failed(); return; }
      setBuilt(1);
      const go = resumeWhenBuilt.current;
      resumeWhenBuilt.current = null;
      go?.();
    })();
    return () => {
      if (left) return;
      left = true;
      if (stop) stop(); else { made.dispose(); el.remove(); }
    };
  }, [world, grid, nav]);

  function resetTouch() {
    setStickRun(false);
    setTouchRun(false);
  }

  /**
   * 판 하나에 들어간다(새 탐험이든 이어하기든). 장면(상자 열림·땅의 것·옷차림)과 화면 상태를 그 판에
   * 맞춘다. 뒤지는 중·먹는 중인 것은 없이 시작한다.
   */
  function enter(r: RestoredRun) {
    sound.unlock();
    player.current = r.player;
    setLevel(r.player.level);
    // 7단계: 자다가 저장한 판이면 이어서 잔다(깰 시각은 세이브에 있다. 잠든 때의 수치는 알 수 없어 지금 값으로 둔다).
    const sl: Sleep | null = r.sleepUntil !== null ? { from: r.clock, until: r.sleepUntil, before: { fatigue: r.player.fatigue, hunger: r.player.hunger, thirst: r.player.thirst } } : null;
    if (sl) { r.player.x = BEDSIDE.x; r.player.z = BEDSIDE.z; }
    r.player.asleep = !!sl;
    run.current = { exp: r.exp, horde: r.horde, painter: run.current.painter ? new MapPainter(world, OUTDOOR_LOOTABLES, r.exp) : null, eq: r.eq, using: null, seed: r.seed, shelter: r.shelter, repair: null, raids: r.raids, sleep: sl, quick: r.quick, torch: r.torch, arm: newFirearm(), draw: 1, indoors: r.indoors, doorWork: null, trans: null, vehicles: r.vehicles, pumps: r.pumps, driving: r.driving, wrecks: r.wrecks, supply: r.supply, rescue: r.rescue, carWork: null, craftWork: null };
    setSleeping(sl);
    setAlert(null);
    // 건설 모드·감시탑·창고는 닫힌 채 시작한다(구조물 그림은 다음 프레임에 쉘터에 맞춰 다시 짓는다).
    build.current.on = false; build.current.place = false; build.current.armed = null;
    setBuilding(false);
    setStorage(null);
    setBench(null);
    setWatch(null);
    setStanding(r.shelter.standing().length);
    stageSeen.current = r.shelter.stage();
    const scene = sceneRef.current;
    scene?.resetRun();
    throws.current.clear();
    scene?.setThrows(throws.current);
    readyToss(null);
    toss.current.last = null;
    scene?.dress(r.eq);
    // 11단계: 차들과 탄 차(차에서 저장했으면 그 차에 앉아 이어 간다). 계기판·운전 버튼 모듈을 뒤에서 받아 둔다.
    void loadVehicleUi().catch(() => undefined);
    scene?.setVehicles(r.vehicles);
    scene?.setDriving(r.driving);
    r.horde.hull = r.driving ? hullOf(r.driving) : null;
    setDrivingUi(!!r.driving);
    setCarHud(null);
    setCarPanel(null);
    // 경적 간격은 판의 게임 시간으로 잰다. 새 판·이어하기는 시간이 처음부터라 지난 판의 값을 지운다.
    hornAt.current = -99;
    cycleTold.current = { week: 0, round: 0, herd: false, weather: null };
    driveTouch.current = { throttle: false, reverse: false, brake: false, left: false, right: false };
    for (const l of ALL_LOOTABLES) scene?.setLoot(l.id, r.exp.status(l.id));
    // 9단계: 건물 안에서 저장했으면 그 건물 안에서 이어 간다.
    scene?.setInterior(r.indoors.active?.def ?? null);
    if (fadeVeil.current) fadeVeil.current.style.opacity = '0';
    setEquipment({ ...r.eq, wear: { ...r.eq.wear } });
    setQuickUi(quickUiOf(r.quick, r.exp.bag, r.eq, r.torch));
    setGunUi(gunUiOf(r.eq, r.exp.bag, false));
    setQuickFlash(null);
    triggerHeld.current = false;
    touchAim.current = null;
    releaseAim.current = null;
    clock.current = { played: r.played, death: -1, game: r.clock };
    setSky(skyOf(r.seed, r.clock, r.raids, 0, r.rescue));
    saveClock.current = { since: 0, dirty: false };
    dropPress();
    setBag([...r.exp.bag]);
    setSearched(r.exp.searched());
    setKills(r.horde.kills);
    setKillFeed([]);
    setNear([]);
    setMark(null);
    setHurt({ key: 0, side: null });
    goalShown.current = null;
    setGoal(null);
    setHelp(false);
    setTiredKey(0);
    setFeed([]);
    visited.current = new Set(r.zones);
    setVisitedList([...visited.current]);
    regionsSeen.current = new Set(r.regions);
    setRegionList([...regionsSeen.current]);
    districtsSeen.current = new Set(r.districts);
    setToasts([]);
    resetTouch();
    setPanel(null);
    fallen.current = false;
    setOver(null);
    setEscape(null);
    setPaused(false);
    setConfirm(null);
    setScreen('play');
  }

  /** 새 탐험: 가방·뒤진 곳·지도를 처음으로, 좀비는 새 자리에. 시작하자마자 한 번 저장한다. */
  /** 멈춤 창에서 이 판의 난이도를 바꾼다(38단계). 바로 듣는다. */
  function pickLevel(v: Level) {
    player.current.level = v;
    setLevel(v);
    markDirty();
  }

  function startNew() {
    // 쓰러진 판을 접고 새로 시작한다: 진 판으로 적는다(37단계). 떠난 판은 탈 때 이미 적었다.
    if ((over || fallen.current) && run.current.rescue.state !== 'done') reportEnd('lose');
    play.reset();
    const fresh = freshRun(world, grid, nav);
    fresh.player.level = newLevel;
    enter(fresh);
    requestSave();
  }

  /** 세이브에서 이어 간다. 본 저장이 깨져 백업을 불렀으면 그렇다고 알린다. */
  function continueFrom(data: SaveData, how?: { recovered?: boolean }) {
    enter(restoreRun(data, world, grid, nav));
    if (how?.recovered) pushFeed(L('저장이 손상되어 바로 전 저장에서 이어 간다', 'Save was damaged, continuing from the one before'), 'warn');
    else pushFeed(L(`저장한 곳에서 이어 간다 · ${clockText(data.time.clock)}`, `Continuing from your save · ${clockText(data.time.clock)}`), 'info');
  }
  const continueRef = useRef(continueFrom);
  continueRef.current = continueFrom;

  /** 지운 뒤 확인할 세이브가 있는가(새 탐험을 누르면 확인을 받는다). */
  const hasSave = saveInfo.status === 'ok' || saveInfo.status === 'corrupt' || saveInfo.status === 'future' || saveStatus.at !== null;

  /** 탐험 시작·새 탐험 버튼: 세이브가 있으면 지워도 되는지 먼저 묻는다. */
  function askNew() {
    if (hasSave) setConfirm('new');
    else startNew();
  }

  /** 세이브를 지운다. 지우지 못하면 새로 시작하지 않는다(남은 세이브와 섞이지 않게). */
  async function wipe(): Promise<boolean> {
    const st = store.current;
    if (!st) return false;
    const ok = await st.clear();
    setSaveInfo(ok ? { status: 'none', persistent: st.persistent } : { status: 'corrupt', persistent: st.persistent });
    if (!ok) setMenuNote(L('저장을 지우지 못했습니다. 브라우저 저장 공간 설정을 확인해 주세요.', 'Could not clear the save. Check your browser storage settings.'));
    return ok;
  }

  async function confirmNew() {
    setConfirm(null);
    if (await wipe()) startNew();
  }

  async function confirmClear() {
    setConfirm(null);
    if (await wipe()) setMenuNote(L('저장을 지웠습니다.', 'Save cleared.'));
  }

  /** 쓰러진 뒤: 마지막 저장을 다시 읽어 이어 간다. 읽을 수 없으면 처음 화면으로. */
  async function continueLatest() {
    const st = store.current;
    const r = st ? await st.load() : null;
    if (st && r?.status === 'ok') { continueFrom(r.data, r); return; }
    toMenu();
    if (st && r) setSaveInfo({ ...r, persistent: st.persistent });
    setMenuNote(L('마지막 저장을 읽을 수 없습니다.', 'Could not read the last save.'));
  }

  function toMenu() {
    // 나가기 전에 저장하고(쓰러졌으면 저장하지 않는다), 처음 화면의 이어하기를 그 저장에 맞춘다.
    const st = store.current;
    if (st) {
      setSaveInfo(i => ({ status: 'checking', persistent: i.persistent }));
      void st.save(() => snapshotRef.current()).then(() => st.load()).then(r => setSaveInfo({ ...r, persistent: st.persistent }));
    }
    setMenuNote('');
    toggleBuild(false);
    // 알림은 애니메이션이 끝나야 지워지는데, 그 전에 처음 화면으로 가면 다음 판에 다시 뜬다.
    setToasts([]);
    setFeed([]);
    resetTouch();
    setPanel(null);
    if (over) fallen.current = true;
    setOver(null);
    setEscape(null);
    setPaused(false);
    setConfirm(null);
    setScreen('menu');
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect();
    pointer.current = { x: e.clientX - r.left, y: e.clientY - r.top };
    // 한 단추를 누른 채 다른 단추를 누르면 pointerdown이 아니라 여기로 온다(조준한 채 쏘기).
    if (e.button !== -1) pressMouse(e);
  };
  // 왼쪽 클릭: 쇠지렛대를 조준점 쪽으로 휘두른다.
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // 가방을 연 채 바깥(세상)을 누르면 가방을 닫기만 한다.
    if (bagShown.current) { setPanel(null); return; }
    if (e.pointerType === 'mouse') onPointerMove(e);
  };
  /** 지도 창이 보이는 땅: 둘레(내 자리 가운데) 또는 전체(돌려 그린 월드가 다 들어가게 √2배). */
  const mapView = () => (mapZoom === 'near' ? { center: { x: player.current.x, z: player.current.z }, radius: MAP.nearRadius } : { center: { x: 0, z: 0 }, radius: (WORLD_HALF + 4) * Math.SQRT2 });
  /** 지도를 눌러 목적지를 찍는다(28단계). 찍어 둔 표시를 다시 누르면 지운다. */
  const pickMark = (u: number, v: number) => {
    const { center, radius } = mapView(), at = mapPoint(u, v, center, radius);
    if (mark && Math.hypot(at.x - mark.x, at.z - mark.z) < radius * 0.05) { setMark(null); return; }
    if (Math.max(Math.abs(at.x), Math.abs(at.z)) > WORLD_HALF) return;
    setMark(at);
  };
  /** 가방에서 끌어다 세상에 놓으면 버린다(28단계). 주변 칸에서 끌어온 것은 그대로 둔다. */
  const onWorldDrop = (e: React.DragEvent<HTMLDivElement>) => {
    const d = draggedOf(e);
    if (!d) return;
    e.preventDefault();
    bagRef.current?.discard(d);
  };
  const pressMouse = (e: React.PointerEvent<HTMLDivElement>) => {
    if (bagShown.current) return;
    // 오른쪽 단추: 누르는 동안 조준한다(21단계).
    // 던지려고 겨누는 중이면 거둔다(39단계).
    if (e.button === 2 && e.buttons & 2) { if (toss.current.item) readyToss(null); else if (live.current) sight.current.hold = true; return; }
    if (e.button !== 0 || !(e.buttons & 1)) return;
    // 건설 모드에서는 클릭이 놓기다(6단계).
    if (build.current.on) { if (live.current) build.current.place = true; return; }
    attack();
    // 누르고 있으면 소총은 이어 쏜다(8단계). 놓는 것은 window의 pointerup이 본다.
    triggerHeld.current = true;
  };

  /** 창고 창의 옮기기: 들어간 만큼만 옮기고(넘치면 일부), 결과 문장을 돌려준다. 개수는 늘거나 사라지지 않는다. */
  const moveStorage = (from: 'bag' | 'store', slot: number, n: number): string => {
    const { shelter, exp } = run.current, s = storage ? shelter.get(storage.id) : undefined;
    if (!s?.items || s.hp <= 0) return L('창고가 부서졌다', 'The storage is destroyed');
    const [src, dst] = from === 'bag' ? [exp.bag, s.items] : [s.items, exp.bag];
    const st = src[slot];
    if (!st) return '';
    const name = ITEMS[st.item].name;
    const moved = transfer(src, slot, dst, n);
    if (!moved) return from === 'bag' ? L('창고가 가득 찼다', 'Storage is full') : L('가방이 가득 찼다. 가방에 한 칸을 비우자.', 'Bag is full. Free a slot in the bag.');
    setBag([...exp.bag]);
    setStorage({ id: s.id, items: [...s.items] });
    markDirty();
    return L(`${name} ${moved}개를 ${from === 'bag' ? '창고에 넣었다' : '가방에 넣었다'}${moved < n ? ` · 자리가 모자라 ${n - moved}개는 그대로` : ''}`, `Moved ${name} ×${moved} to the ${from === 'bag' ? 'storage' : 'bag'}${moved < n ? ` · No room, ${n - moved} stayed` : ''}`);
  };

  /** 트렁크 옮기기(11단계): 창고와 같다(들어간 만큼만 옮기고 결과 문장을 돌려준다). */
  const moveTrunk = (v: Vehicle, from: 'bag' | 'store', slot: number, n: number): string => {
    const { exp } = run.current;
    const [src, dst] = from === 'bag' ? [exp.bag, v.trunk] : [v.trunk, exp.bag];
    const st = src[slot];
    if (!st) return '';
    const name = ITEMS[st.item].name;
    const moved = transfer(src, slot, dst, n);
    if (!moved) return from === 'bag' ? L('트렁크가 가득 찼다', 'Trunk is full') : L('가방이 가득 찼다. 가방에 한 칸을 비우자.', 'Bag is full. Free a slot in the bag.');
    setBag([...exp.bag]);
    setCarPanel(c => c && { ...c, rev: c.rev + 1 });
    markDirty();
    return L(`${name} ${moved}개를 ${from === 'bag' ? '트렁크에 넣었다' : '가방에 넣었다'}${moved < n ? ` · 자리가 모자라 ${n - moved}개는 그대로` : ''}`, `Moved ${name} ×${moved} to the ${from === 'bag' ? 'trunk' : 'bag'}${moved < n ? ` · No room, ${n - moved} stayed` : ''}`);
  };
  /** 짐 풀기(41단계)로 넣지 않을 것: 퀵슬롯에 올린 것과, 들었거나 퀵슬롯에 올린 총의 탄. */
  const keepItems = (): ReadonlySet<ItemId> => {
    const { quick, eq } = run.current, keep = new Set<ItemId>(quick.flatMap(q => (q ? [q] : [])));
    for (const id of [eq.weapon, ...quick]) { const gun = id && itemInfo(id).equip?.gun; if (gun) keep.add(GUNS[gun].ammo); }
    return keep;
  };
  /** 짐 풀기와 정리의 결과 글. 창고와 트렁크가 함께 쓴다. */
  const unloadInto = (store: Bag, where: string): string => {
    const { exp } = run.current, { moved, left } = unload(exp.bag, store, keepItems());
    if (!moved) return left ? L(`${where}에 자리가 없다`, `No room in the ${where.toLowerCase()}`) : L('넣을 것이 없다', 'Nothing to store');
    setBag([...exp.bag]);
    sound.play('pickup');
    markDirty();
    return L(`${moved}개를 ${where}에 넣었다${left ? ` · 자리가 모자라 ${left}개는 그대로` : ''}`, `Moved ${moved} to the ${where.toLowerCase()}${left ? ` · No room, ${left} stayed` : ''}`);
  };
  const tidyUp = (store: Bag): string => {
    tidied(store).forEach((s, i) => { store[i] = s; });
    markDirty();
    return L('같은 것끼리 모아 정리했다', 'Stacked like items together');
  };
  /** 열린 창고에 한 일을 화면에 올린다. */
  const withStorage = (work: (items: Bag) => string): string => {
    const s = storage ? run.current.shelter.get(storage.id) : undefined;
    if (!s?.items || s.hp <= 0) return L('창고가 부서졌다', 'The storage is destroyed');
    const said = work(s.items);
    setStorage({ id: s.id, items: [...s.items] });
    return said;
  };
  const withTrunk = (v: Vehicle, work: (items: Bag) => string): string => {
    const said = work(v.trunk);
    setCarPanel(c => c && { ...c, rev: c.rev + 1 });
    return said;
  };
  const closeCarPanel = () => { setPanel(null); setCarPanel(null); };

  const materials = BUILD_MATERIALS.map(item => ({ item, n: countItem(bag, item) }));

  /** 가방 창의 할 일. 가방을 여는 동안에도 게임은 흐르지만, 가방·장비는 누르는 순간 바로 바꾸고 화면 상태를 따라 올린다. */
  const bagActions: BagActions = {
    onTake: id => takeNear(id),
    onTakeAll: () => {
      const rows = nearRows(), left = rows.filter(r => takeNear(r.id, true)).length;
      if (left < rows.length) sound.play('pickup');
      else sound.play('deny');
      return left ? L(`가방이 가득 차서 ${left}개는 두었다`, `Bag is full, left ${left} behind`) : '';
    },
    onUse: slot => {
      const picked = run.current.exp.bag[slot]?.item;
      if (picked && itemInfo(picked).torch) return switchTorch(true);
      const r = run.current, u = startUse(player.current, r.exp.bag, slot);
      if ('reason' in u) return u.reason;
      // 가방을 닫고 그 자리에서 쓴다(뒤지던 것은 그만둔다).
      beginUse(u);
      setPanel(null);
      return null;
    },
    onDrop: (slot, n) => {
      const p = player.current, { exp } = run.current;
      const st = dropFromBag(exp.bag, slot, n);
      if (!st) return L('버릴 수 없는 물건이다', 'This cannot be dropped');
      const name = ITEMS[st.item].name;
      // 발밑에 둔다. 좀비가 떨어뜨린 것과 같아서 F로 다시 주울 수 있다. 발밑에 버린 같은 것이 있으면 거기에 보탠다.
      exp.dropHere(p.x, p.z, st, L(`내려놓은 ${name}`, `Dropped ${name}`));
      setBag([...exp.bag]);
      refreshNear();
      markDirty();
      return L(`${name} ${st.n}개를 발밑에 내려놓았다. ${coarse ? '손 버튼' : 'F'}로 다시 주울 수 있다.`, `Dropped ${name} ×${st.n} at your feet. Pick it up again with ${coarse ? 'the hand button' : 'F'}.`);
    },
    onEquip: slot => {
      const item = run.current.exp.bag[slot]?.item;
      const msg = equipSlot(slot);
      // 가방에서 새로 든 무기는 빈 퀵슬롯에 올린다(8단계).
      if (item && isQuickWeapon(item)) autoQuick(run.current.quick, item);
      setQuickUi(quickUiOf(run.current.quick, run.current.exp.bag, run.current.eq, run.current.torch));
      return msg;
    },
    onUnequip: which => {
      const { exp, eq, arm } = run.current;
      const item = eq[which];
      if (which === 'weapon' && player.current.swing) return L('휘두르는 중에는 바꿀 수 없다', 'Cannot switch mid-swing');
      const r = unequip(exp.bag, eq, which);
      if (r === 'bagFull' && which === 'pack') return L(`짐이 넘쳐 벗을 수 없다. 배낭까지 ${bagSize(null)}칸에 들어가야 한다.`, `Too much to carry to take it off. Everything, backpack included, must fit in ${bagSize(null)} slots.`);
      if (r === 'bagFull') return L('가방이 가득 차서 벗을 수 없다. 가방에 한 칸을 비우자.', 'Bag is full, cannot take it off. Free a slot in the bag.');
      if (r === 'empty' || !item) return '';
      if (which === 'weapon') { cancelReload(arm); afterWeaponChange(false); }
      else afterGear();
      sound.play('equip');
      const name = ITEMS[item].name;
      return L(`${name}${objectParticle(name)} 가방에 넣었다${which === 'weapon' ? ' · 맨주먹으로 싸운다' : ''}`, `Put ${name} in the bag${which === 'weapon' ? ' · Fighting bare-handed' : ''}`);
    },
    onDropGear: which => {
      const { exp, eq, arm } = run.current, p = player.current;
      if (which === 'weapon' && p.swing) return L('휘두르는 중에는 바꿀 수 없다', 'Cannot switch mid-swing');
      const st = takeOff(exp.bag, eq, which);
      if (st === 'bagFull') return L(`짐이 넘쳐 벗을 수 없다. 배낭에 든 것이 ${bagSize(null)}칸에 들어가야 한다.`, `Too much to carry to take it off. What is in the backpack must fit in ${bagSize(null)} slots.`);
      if (st === 'empty') return '';
      const name = ITEMS[st.item].name;
      exp.dropHere(p.x, p.z, st, L(`내려놓은 ${name}`, `Dropped ${name}`));
      if (which === 'weapon') { cancelReload(arm); afterWeaponChange(false); }
      else afterGear();
      sound.play('equip');
      refreshNear();
      return L(`${name}${objectParticle(name)} 발밑에 내려놓았다${which === 'weapon' ? ' · 맨주먹으로 싸운다' : ''}`, `Dropped ${name} at your feet${which === 'weapon' ? ' · Fighting bare-handed' : ''}`);
    },
    onAttach: slot => {
      const { exp, eq } = run.current, item = exp.bag[slot]?.item, g = gunOf(eq);
      const done = attachPart(exp.bag, eq, slot);
      if (done === 'noGun') return L('총을 들고 있어야 달 수 있다', 'Hold a gun to attach it');
      if (done === 'notFit') return L(`${g!.name}에는 달 수 없다`, `Does not fit ${g!.name}`);
      if (done === 'same') return L('이미 같은 것이 달려 있다', 'The same part is already attached');
      if (done === 'notPart' || !item) return '';
      // 탄창을 바꾸면 하던 재장전은 처음부터다.
      if (PARTS[itemInfo(item).part!].slot === 'magazine') cancelReload(run.current.arm);
      afterGear();
      sound.play('equip');
      return L(`${g!.name}에 ${ITEMS[item].name}${objectParticle(ITEMS[item].name)} 달았다${PARTS[itemInfo(item).part!].slot === 'optic' ? ` · ${coarse ? '조준 버튼' : '우클릭'}으로 겨눈다` : ''}`, `Fitted ${ITEMS[item].name} to ${g!.name}${PARTS[itemInfo(item).part!].slot === 'optic' ? ` · Aim with ${coarse ? 'the aim button' : 'right click'}` : ''}`);
    },
    onDetach: which => {
      const { exp, eq } = run.current, part = eq.wear[which];
      const done = detachPart(exp.bag, eq, which);
      if (done === 'bagFull') return L('가방이 가득 차서 뗄 수 없다. 가방에 자리를 비우자.', 'Bag is full, cannot detach. Free space in the bag.');
      if (done === 'empty' || !part) return '';
      if (which === 'magazine') cancelReload(run.current.arm);
      afterGear();
      sound.play('equip');
      return L(`${PARTS[part].name}${objectParticle(PARTS[part].name)} 떼어 가방에 넣었다`, `Detached ${PARTS[part].name} into the bag`);
    },
    onQuick: (i, item) => {
      const q = run.current.quick, name = ITEMS[item].name;
      if (q[i] === item) { clearQuick(q, i); markDirty(); setQuickUi(quickUiOf(q, run.current.exp.bag, run.current.eq, run.current.torch)); return L(`${name}${objectParticle(name)} 퀵슬롯 ${i + 1}에서 내렸다`, `Removed ${name} from quick slot ${i + 1}`); }
      if (!assignQuick(q, i, item)) return L('퀵슬롯에 올릴 수 없는 물건이다', 'This cannot go in a quick slot');
      markDirty();
      setQuickUi(quickUiOf(q, run.current.exp.bag, run.current.eq, run.current.torch));
      return L(`${name}${objectParticle(name)} 퀵슬롯 ${i + 1}에 올렸다 · ${coarse ? '화면 아래 칸을 눌러' : `${i + 1} 키로`} ${isQuickWeapon(item) ? '꺼내 든다' : itemInfo(item).torch ? '켜고 끈다' : '쓴다'}`, `Assigned ${name} to quick slot ${i + 1} · ${coarse ? 'Tap the slot at the bottom' : `Press ${i + 1}`} to ${isQuickWeapon(item) ? 'draw' : itemInfo(item).torch ? 'toggle' : 'use'}`);
    },
  };

  const used = bag.filter(Boolean).length;
  const low = hud.health <= PLAYER.maxHealth * 0.3;
  /** 몸 상태(28단계): 넓은 화면은 아래 가운데, 휴대폰은 왼쪽 위. */
  const status = (
    <StatusBar denied={tiredKey} note={hud.winded ? L('탈진 · 멈춰서 숨 고르기', 'Winded · Stop and catch your breath') : !hud.canAttack ? L('숨이 차서 휘두를 수 없다', 'Too winded to swing') : hud.cap < PLAYER.maxStamina ? L(`${hud.thirst <= 0 ? '탈수' : FATIGUE_LABEL[fatigueLevel(hud.fatigue)]} · 최대 ${hud.cap}까지만 찬다`, `${hud.thirst <= 0 ? 'Dehydrated' : FATIGUE_LABEL[fatigueLevel(hud.fatigue)]} · Fills only up to ${hud.cap}`) : ''}
      s={{ health: hud.health, boost: hud.boost, healTo: hud.healTo, stamina: hud.stamina, cap: hud.cap, winded: hud.winded, hunger: hud.hunger, thirst: hud.thirst, fatigue: hud.fatigue, head: equipment.head, vest: equipment.armor, pack: equipment.pack, torch: hud.torch, torchLow: hud.torchLow }} />
  );
  /** 가운데 알림(업적·새 지역). 휴대폰은 왼쪽 줄에 끼워 다른 것과 겹치지 않게 한다. */
  const toastCard = toast && <p className="dz-toast" role="status" key={toast.id} onAnimationEnd={() => setToasts(q => q.filter(t => t.id !== toast.id))}><span>{toast.label}</span>{toast.text}</p>;
  /** 미니맵과 저장 표시(28단계): 넓은 화면은 오른쪽 아래, 휴대폰은 오른쪽 위. */
  const mapCol = (
    <div className="dz-mapcol">
      <SaveChip status={saveStatus} />
      <button type="button" className="dz-mini" aria-label={L(`지도 열기. 현재 위치 ${hud.zone}`, `Open map. Current location ${zoneLabel(hud.zone)}`)} onClick={() => togglePanel('map')}>
        <canvas ref={mini} aria-hidden="true" />
        <strong aria-live="polite">{zoneLabel(hud.zone)}</strong>
      </button>
    </div>
  );
  const bagButton = (kind: string, size: number) => (
    <button type="button" className={`${kind} dz-bagbtn`} aria-label={L(`가방 열기, ${used}/${bag.length}칸`, `Open bag, ${used}/${bag.length} slots`)} onClick={() => { tabBag.current = false; togglePanel('bag'); }}>
      <BackpackIcon size={size} weight="bold" aria-hidden="true" /><small>{used}/{bag.length}</small>
    </button>
  );
  /** 휴대폰 줍기 목록: 고를 것이 둘 넘게 있고 손 버튼이 할 일도 줍기일 때, 손 버튼과 안내 띠를 대신한다. */
  /** 화면에 적는 키 이름: 게임패드를 쓰는 동안은 그 단추 이름. */
  const kbd = (k: string) => (padOn ? padGlyph(k) : k);
  const picking = coarse && near.length > 1 && prompt?.action === 'pickup' && !building && panel !== 'bag';

  /** 던지기 칸에 보일 것(39단계): 겨누는 것, 마지막에 고른 것, 가방의 첫째. */
  const throwUi = tossUi ?? THROW_ORDER.filter(id => countItem(bag, id) > 0).sort((a, b) => Number(b === toss.current.last) - Number(a === toss.current.last))[0] ?? null;
  return (
    <main className="dz-app" lang={LANG} data-screen={screen} data-building-world={built < 1 ? '' : undefined} data-hud={coarse ? 'touch' : 'wide'} data-pad={padOn ? '' : undefined} data-bag={panel === 'bag' ? '' : undefined} data-build={building ? '' : undefined} onContextMenu={e => { if (screen === 'play') e.preventDefault(); }} data-text={textSize} style={{ '--dz-ui': uiScale } as CSSProperties}
      onDragStart={() => keys.current.clear()} onDragEnd={() => keys.current.clear()}>
      <div ref={stage} className="dz-stage" onPointerMove={onPointerMove} onPointerDown={onPointerDown} onPointerLeave={() => { pointer.current = null; }}
        onDragOver={e => { if (isDragged(e)) e.preventDefault(); }} onDrop={onWorldDrop} />
      {/* 밤(7단계): 화면 가장자리가 어두워져 둘레만 보인다(세기는 프레임마다 시계에 맞춘다). */}
      <div ref={nightVeil} className="dz-night" aria-hidden="true" />
      <div ref={fadeVeil} className="dz-fade" aria-hidden="true" />
      <div ref={exitHint} className="dz-exit-hint" data-on="false" aria-hidden="true"><span className="dz-exit-arrow" />{L('출구', 'Exit')}</div>
      {[0, 1].map(i => <div key={i} ref={el => { markHints.current[i] = el; }} className="dz-mark-hint" data-on="false" aria-hidden="true"><span className="dz-mark-arrow" /><span /></div>)}
      <div className="dz-film" aria-hidden="true" />
      {screen === 'play' && <div ref={scopeRing} className="dz-scope" data-optic={sightUi ?? undefined} aria-hidden="true" />}
      {screen === 'play' && <div className="dz-hurt" key={hurt.key} data-low={low || undefined} data-hit={hurt.key > 0 || undefined} data-side={hurt.side ? '' : undefined} aria-hidden="true" />}
      {/* 맞은 방향(26단계): 때린 쪽 가장자리만 진하게 붉다. */}
      {screen === 'play' && hurt.side && <div className="dz-hurt-side" key={`side-${hurt.key}`} style={{ '--x': `${hurt.side.x}%`, '--y': `${hurt.side.y}%` } as CSSProperties} aria-hidden="true" />}
      {renderError && <p className="dz-error" role="alert">{renderError}</p>}

      {screen === 'menu' && (
        <section className="dz-menu" aria-labelledby="dz-title">
          <p className="dz-kicker">HOLD TILL DAWN</p>
          <h1 id="dz-title">FENCELINE</h1>
          <p className="dz-lede">{L('문명이 무너진 뒤의 주택가. 남서쪽 마당의 단층집이 당신의 임시 쉘터입니다. 동네를 뒤져 쓸 만한 것을 모으세요. 거리에는 그것들이 돌아다닙니다.', 'A neighborhood after civilization fell. The bungalow in the southwest yard is your makeshift shelter. Search the area and gather anything useful. Those things roam the streets.')}</p>
          <SaveCard info={saveInfo} onClear={() => setConfirm('clear')} />
          {/* 저장이 있으면 새 탐험을 물을 때 고른다. */}
          {saveInfo.status === 'none' && <DifficultyRow value={newLevel} onPick={pickNewLevel} />}
          <div className="dz-actions">
            {saveInfo.status === 'ok' ? (
              <>
                <button type="button" className="dz-primary" onClick={() => continueFrom(saveInfo.data, saveInfo)} disabled={!!renderError || built < 1} data-kit-autofocus="">{built < 1 && !renderError ? L(`월드 준비 중 ${Math.round(built * 100)}%`, `Preparing world ${Math.round(built * 100)}%`) : L('이어하기', 'Continue')}</button>
                <button type="button" className="dz-secondary" onClick={askNew} disabled={!!renderError || built < 1}>{L('새 탐험', 'New run')}</button>
              </>
            ) : (
              <button type="button" className="dz-primary" onClick={askNew} disabled={!!renderError || built < 1 || saveInfo.status === 'checking'} data-kit-autofocus="">
                {built < 1 && !renderError ? L(`월드 준비 중 ${Math.round(built * 100)}%`, `Preparing world ${Math.round(built * 100)}%`) : saveInfo.status === 'checking' ? L('저장 확인 중…', 'Checking save…') : L('탐험 시작', 'Start run')}
              </button>
            )}
            <button type="button" className="dz-secondary" onClick={() => setHelp(true)}>{L('게임 방법', 'How to play')}</button>
            {coarse && <FullscreenButton />}
            <button type="button" className="dz-secondary" onClick={onExit}><ArrowLeftIcon size={16} aria-hidden="true" />{L('게임 허브', 'Game hub')}</button>
          </div>
          {built < 1 && !renderError && <div className="dz-loadbar" role="progressbar" aria-label={L('월드 준비', 'Preparing world')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(built * 100)}><i style={{ transform: `scaleX(${built})` }} /></div>}
          {menuNote && <p className="dz-menu-note" role="status">{menuNote}</p>}
          <FirstKeys coarse={coarse} />
          <p className="dz-build">{L('개발 중인 시험판 · 진행은 이 브라우저에 자동으로 저장돼요.', 'Work in progress · your run saves to this browser automatically.')}</p>
          {/* 언어: 바꾸면 다시 불러온다(lang.ts). 처음 화면에만 둔다: 판 도중에 다시 불러오지 않게. */}
          <div className="dz-lang" role="group" aria-label="Language">
            {LANGS.map(l => <button key={l} type="button" lang={l} aria-pressed={LANG === l} onClick={() => pickLang(l)}>{LANG_LABEL[l]}</button>)}
          </div>
        </section>
      )}

      {screen === 'play' && (
        <>
          <header className="dz-hud">
            <div className="dz-left">
              {coarse && status}
              {coarse && toastCard}
              {perfOn && <pre className="dz-perf" ref={perfBox} aria-hidden="true"><span>{L('성능 재는 중…', 'Measuring performance…')}</span><span className="dz-perf-more" /></pre>}
              {goal && guideOn && !ended && !sleeping && <GoalCard goal={goal} />}
              <ol className="dz-feed" aria-live="polite" ref={feedRef}>
                {feed.map(f => <li key={f.id} data-tone={f.tone} onAnimationEnd={() => setFeed(list => list.filter(x => x.id !== f.id))}>{f.text}</li>)}
              </ol>
            </div>
            <Compass ref={compass} />
            <BossBar ref={bossBar} />
            <div className="dz-side">
              <div className="dz-buttons">
                <button type="button" className="dz-icon" aria-label={L('일시정지', 'Pause')} onClick={pause}><PauseIcon size={20} weight="bold" /></button>
                {/* 휴대폰은 퀵슬롯 옆에 선다(34단계). 퀵슬롯이 없는 동안(건설·운전)만 여기. */}
                {(!coarse || building || drivingUi) && bagButton('dz-icon', 20)}
                <button type="button" className="dz-icon dz-buildbtn" aria-pressed={building} aria-label={building ? L('건설 모드 닫기', 'Close build mode') : L('건설 모드', 'Build mode')} onClick={() => toggleBuild()} disabled={!!watch || !!sleeping || drivingUi}>
                  <HardHatIcon size={20} weight="bold" aria-hidden="true" />{standing > 0 && <small>{standing}</small>}
                </button>
              </div>
              {coarse && mapCol}
              <div className="dz-chips">
                <ClockChip sky={sky} />
                <p className="dz-tally" role="status" aria-label={L(`쓰러뜨린 좀비 ${kills}`, `Zombies killed ${kills}`)}><SkullIcon size={14} weight="fill" aria-hidden="true" />{kills}</p>
              </div>
              <KillFeed kills={killFeed} onEnd={id => setKillFeed(list => list.filter(k => k.id !== id))} />
            </div>
          </header>
          {!coarse && mapCol}

          {/* 감시탑 위에서는 감시 패널이 내려가기를 안내하니 프롬프트를 겹쳐 띄우지 않는다. */}
          {prompt && !ended && !building && !watch && !sleeping && !drivingUi && !picking && (
            <div className="dz-prompt" data-hold={isHold(prompt.action) || undefined} data-action={prompt.action} data-busy={prompt.busy || undefined} data-coarse={coarse || undefined} role="status">
              {/* 시간이 걸리는 일을 하는 동안에는 키 자리에 둥근 진행 표시와 남은 초(28단계). */}
              {prompt.busy ? <CastRing ref={cast} />
                : !coarse && <kbd>{prompt.action === 'wait' ? <ClockIcon size={14} weight="bold" aria-hidden="true" /> : prompt.action === 'locked' || prompt.action === 'barred' ? <LockIcon size={14} weight="bold" aria-hidden="true" /> : kbd('F')}</kbd>}
              <span>
                <b>{prompt.busy ? L(`${prompt.verb ?? ACTION_LABEL[prompt.action]} 중…`, `${prompt.verb ?? ACTION_LABEL[prompt.action]}…`) : `${isHold(prompt.action) ? L('꾹 눌러 ', 'Hold: ') : ''}${ACTION_LABEL[prompt.action]}`}</b> · {prompt.name}
                {prompt.detail && <small> · {prompt.detail}</small>}
              </span>
              {prompt.alt && !coarse && <em className="dz-prompt-alt"><kbd>{kbd(prompt.altKey ?? 'R')}</kbd>{prompt.alt}</em>}
            </div>
          )}

          {watch && !ended && (
            <div className="dz-watch" role="status" aria-live="polite">
              <BinocularsIcon size={20} weight="bold" aria-hidden="true" />
              <p>
                <b>{watch.count ? L(`둘레 ${BUILD.watchRadius}m 안에 ${watch.count}마리`, `${watch.count} within ${BUILD.watchRadius}m`) : L(`둘레 ${BUILD.watchRadius}m 안에 보이는 것이 없다`, `Nothing in sight within ${BUILD.watchRadius}m`)}</b>
                {watch.count > 0 && <small>{L(`가장 가까운 것 ${watch.nearest}m${watch.raiders ? ` · 습격 무리 ${watch.raiders}` : ''}`, `Nearest ${watch.nearest}m${watch.raiders ? ` · Raiders ${watch.raiders}` : ''}`)}</small>}
              </p>
              {/* 휴대폰은 오른쪽 아래 손 버튼이 내려가기다(같은 버튼을 두 번 두지 않는다). */}
              {!coarse && <button type="button" className="dz-secondary" onClick={() => descend()}><LadderIcon size={16} weight="bold" aria-hidden="true" />{L('내려가기', 'Climb down')}<kbd>{kbd('F')}</kbd></button>}
            </div>
          )}

          {/* 자는 중(7단계): 화면을 어둡게 덮고 시각·잠 진행·피로를 보인다. F·버튼으로 일어난다. */}
          {sleeping && !ended && (
            <div className="dz-sleep" role="status" aria-live="polite">
              <div className="dz-sleep-card">
                <MoonIcon size={26} weight="fill" aria-hidden="true" />
                <p><b>{L('잠자는 중', 'Sleeping')}</b>{L(`${sky.day}일차 ${sky.time} · ${timeText(sleeping.until)}에 깬다`, `Day ${sky.day} ${sky.time} · Wake at ${timeText(sleeping.until)}`)}</p>
                <i aria-hidden="true"><span ref={sleepBar} /></i>
                <small>{L(`피로 ${hud.fatigue} · ${FATIGUE_LABEL[fatigueLevel(hud.fatigue)]} · 허기 ${hud.hunger} · 갈증 ${hud.thirst}`, `Fatigue ${hud.fatigue} · ${FATIGUE_LABEL[fatigueLevel(hud.fatigue)]} · Hunger ${hud.hunger} · Thirst ${hud.thirst}`)}</small>
                <button type="button" className="dz-secondary" onClick={() => wake('user')}>{L('일어나기', 'Get up')}{!coarse && <kbd>{kbd('F')}</kbd>}</button>
              </div>
            </div>
          )}

          {/* 습격 알림(7단계): 경고와 결과를 가운데에 잠깐 띄운다(애니메이션이 끝나면 지운다). */}
          {alert && !ended && (
            <p className="dz-alert" data-tone={alert.tone} key={alert.id} role="alert" onAnimationEnd={() => setAlert(null)}>
              <b>{alert.text}</b><span>{alert.sub}</span>
            </p>
          )}

          {/* 퀵슬롯과 든 총(8단계): 아래 가운데(휴대폰은 조이스틱 위). 건설 모드에서는 건설 창이 그 자리를 쓴다. */}
          {/* 11단계: 탄 동안에는 퀵슬롯 자리에 차 계기판. */}
          {drivingUi && carHud && !ended && !sleeping && <Suspense fallback={null}><VehicleHud hud={carHud} coarse={coarse} /></Suspense>}
          <div className="dz-bottom">
            {tossUi && !ended && <p className="dz-toss-tip"><b>{ITEMS[tossUi].name}</b>{coarse ? L('버튼을 끌어 겨누고 떼기', 'Drag the button to aim, release') : L('클릭으로 던지기 · 우클릭으로 거두기', 'Click to throw · Right click to cancel')}</p>}
            {!building && !ended && !sleeping && !drivingUi && (
              <div className="dz-hotbar" data-coarse={coarse || undefined}>
                {coarse && bagButton('dz-qslot', 24)}
                <QuickBar slots={quickUi} flash={quickFlash} coarse={coarse} kbd={kbd} onPick={selectQuick} />
                {hud.medicine && <HealSlot item={hud.medicine} n={hud.medicineN} ready={hud.healReady} busy={prompt?.action === 'use'} coarse={coarse} kbd={kbd} onPress={() => healRef.current()} />}
                {/* 치료 칸이 비어도 던지기 칸이 손가락 밑에서 밀리지 않게 자리를 남긴다. */}
                {coarse && throwUi && !hud.medicine && <span className="dz-qgap" aria-hidden="true" />}
                {throwUi && <ThrowSlot item={throwUi} n={countItem(bag, throwUi)} held={!!tossUi} coarse={coarse} kbd={kbd} onPress={() => tossRef.current()} />}
                {!coarse && (gunUi ? <AmmoPanel gun={gunUi} bar={reloadBar} /> : <MeleePanel eq={equipment} />)}
              </div>
            )}
            {!coarse && !sleeping && status}
          </div>

          {building && !ended && <BuildBar ui={buildUi} bag={bag} stores={run.current.shelter.stores()} materials={materials} stage={run.current.shelter.stage()} count={run.current.shelter.structures.length} cap={run.current.shelter.cap()} coarse={coarse} onPick={pickBuild} onRotate={rotateBuild} onClose={() => toggleBuild(false)} />}

          {!coarse && toastCard}
          {coarse && !ended && !sleeping && drivingUi && (
            <Suspense fallback={null}>
              <DriveControls input={driveTouch} engine={carHud?.engine ?? 'off'} canExit={!carHud || carHud.kmh < 3}
                onEngine={() => toggleEngineRef.current()} onHorn={() => honkRef.current()} onNap={() => napRef.current()} onExit={() => interactRef.current()} />
            </Suspense>
          )}
          {coarse && !ended && !sleeping && !drivingUi && (
            <TouchControls stick={stick} active={playing} stickRunning={stickRunOn} onStickRun={setStickRun} running={touchRunOn} winded={hud.winded} onRun={setTouchRun} onAttack={attack} tired={!hud.canAttack} weapon={hud.weaponId}
              gun={gunUi} reloadBar={reloadBar} onReload={() => reloadRef.current()} sighting={sightOn} onSight={toggleSight}
              onFire={{
                down: () => {
                  sound.unlock();
                  // 소총은 누르는 순간부터 이어 쏜다. 한 번 쏘는 총은 손을 뗄 때 쏜다(그동안 끌어서 겨눈다).
                  // 화면 값(gunUi)은 0.1초 늦을 수 있어 실제 장비로 본다.
                  const eq = run.current.eq;
                  fireWeapon.current = toss.current.item ? `toss:${toss.current.item}` : eq.weapon;
                  if (toss.current.item) return;
                  if (gunOf(eq)?.auto) { attack(); triggerHeld.current = true; }
                },
                aim: (dir, far) => { if (toss.current.item) toss.current.aim = dir === null ? null : { dir, far }; else touchAim.current = dir; },
                up: fire => {
                  const eq = run.current.eq, g = gunOf(eq);
                  triggerHeld.current = false;
                  if (toss.current.item) {
                    // 누를 때 이미 이것을 겨누고 있었을 때만 던진다(쏘던 손을 떼다가 날아가지 않게).
                    if (fire && fireWeapon.current === `toss:${toss.current.item}`) { toss.current.release = toss.current.aim ?? 'tap'; attack(); }
                    toss.current.aim = null;
                    fireWeapon.current = null;
                    return;
                  }
                  // 누르는 사이 다른 손가락으로 무기를 바꿨으면(퀵슬롯) 바꾼 총이 뜻하지 않게 한 발 나가지 않게 쏘지 않는다.
                  if (fire && g && !g.auto && eq.weapon === fireWeapon.current) { releaseAim.current = touchAim.current; attack(); }
                  touchAim.current = null;
                  fireWeapon.current = null;
                },
              }}
              toss={tossUi}
              near={picking ? near : null} onTake={id => { const why = takeNear(id); if (why) pushFeed(why, 'warn'); }}
              interact={prompt && !picking && (!prompt.busy || isHold(prompt.action) || prompt.action === 'use') && prompt.action !== 'wait' && !building ? { label: prompt.action === 'use' ? L('그만두기', 'Stop') : ACTION_LABEL[prompt.action], icon: TOUCH_ICON[prompt.action] ?? 'hand', onPress: () => interactRef.current(), onRelease: () => releaseRef.current() } : null}
              alt={prompt?.alt && !prompt.busy && !building ? { label: prompt.altLabel ?? L('수리', 'Repair'), onPress: () => (prompt.altKey === 'T' ? carMenuRef : pressRRef).current() } : null}
              build={building ? { onPlace: () => { if (live.current) build.current.place = true; }, onRotate: rotateBuild, onClose: () => toggleBuild(false), ok: buildUi.ok, demolish: buildUi.kind === 'demolish' } : null} />
          )}
          {panel === 'storage' && storage && (() => {
            const s = run.current.shelter.get(storage.id);
            return s ? <StorageDialog name={STRUCTURES[s.kind].name} bag={bag} store={storage.items} hp={s.hp} maxHp={STRUCTURES[s.kind].maxHp} keep={keepItems()} onMove={moveStorage}
              onUnload={() => withStorage(items => unloadInto(items, L('창고', 'Storage')))} onTidy={() => withStorage(tidyUp)} onClose={() => { setPanel(null); setStorage(null); }} /> : null;
          })()}
          {panel === 'craft' && bench && (() => {
            const r = run.current, s = r.shelter.get(bench);
            const shut = () => { setPanel(null); setBench(null); };
            const start = (why: string | null) => { if (why) sound.play('deny'); else shut(); return why; };
            return s ? (
              <Suspense fallback={null}>
                <CraftDialog name={STRUCTURES[s.kind].name} hp={s.hp} maxHp={STRUCTURES[s.kind].maxHp} sources={[bag, ...r.shelter.stores()]} equipment={equipment} slow={benchMul()} powered={!!r.shelter.power()}
                  onCraft={(id, n) => start(startCraft(s.id, id, n))} onRepair={ref => start(startWeaponRepair(s.id, ref))} onClose={shut} />
              </Suspense>
            ) : null;
          })()}
          {panel === 'vehicle' && carPanel && (() => {
            const r = run.current, v = r.vehicles.find(x => x.id === carPanel.id);
            if (!v) return null;
            const wrench = hasWrench(r.exp.bag, r.eq.weapon), garage = r.shelter.garaged(v.x, v.z), pump = pumpNear(r.pumps, v.x, v.z);
            return (
              <Suspense fallback={null}>
              <VehicleDialog v={v} place={carPlace(v)} bag={bag} tab={carPanel.tab} onTab={tab => setCarPanel(c => c && { ...c, tab })} repairs={repairOptions(v, r.exp.bag, wrench, garage)} mods={modOptions(v, r.exp.bag, wrench || garage)} garage={garage} pump={pump}
                keep={keepItems()} onMove={(from, slot, n) => moveTrunk(v, from, slot, n)} onUnload={() => withTrunk(v, items => unloadInto(items, L('트렁크', 'Trunk')))} onTidy={() => withTrunk(v, tidyUp)}
                onRepair={kind => {
                  const o = repairOptions(v, run.current.exp.bag, hasWrench(run.current.exp.bag, run.current.eq.weapon), garage).find(x => x.kind === kind);
                  if (!o?.ok) return o?.reason ?? '';
                  startCarWork({ car: v.id, kind: 'repair', repair: kind, total: o.time * workMul(player.current), n: 0, verb: L(`${o.label.replace(/ .*/, '')}${kind === 'battery' ? '를 가는' : '를 고치는'}`, kind === 'battery' ? 'Replacing the battery' : kind === 'engine' ? 'Repairing the engine' : 'Repairing the body') });
                  closeCarPanel();
                  return null;
                }}
                onMod={mod => {
                  const o = modOptions(v, run.current.exp.bag, wrench || garage).find(x => x.mod === mod);
                  if (!o?.ok) return o?.reason ?? '';
                  startCarWork({ car: v.id, kind: 'mod', mod, n: 0, total: o.time * workMul(player.current), verb: L(`${o.name}${objectParticle(o.name)} 다는`, `Fitting ${o.name}`) });
                  closeCarPanel();
                  return null;
                }}
                onDrain={n => {
                  const cans = Math.min(n, drainable(v, run.current.exp.bag)), why = siphonBlock(run.current.exp.bag);
                  if (why) return why;
                  if (!cans) return L('한 통(10L)을 채울 만큼 남아 있지 않다', 'Not enough left to fill one can (10L)');
                  startCarWork({ car: v.id, kind: 'drain', n: cans, total: cans * SIPHON.time * workMul(player.current), verb: L('연료를 빼는', 'Siphoning fuel') });
                  closeCarPanel();
                  return null;
                }}
                onPour={n => {
                  const plan = pourPlan(v, run.current.exp.bag, n);
                  if (!plan.cans) return L('부을 연료통이 없다', 'No fuel cans to pour');
                  if (plan.room <= 0.05) return L('차 연료통이 가득 찼다', 'The car tank is full');
                  startCarWork({ car: v.id, kind: 'pour', n: plan.cans, total: plan.cans * 10 * VEHICLE.pourPerL, verb: L('연료를 붓는', 'Pouring fuel') });
                  closeCarPanel();
                  return null;
                }}
                onPump={liters => {
                  const pm = pumpNear(run.current.pumps, v.x, v.z);
                  if (!pm) return L('주유기 옆이 아니다', 'Not next to a gas pump');
                  startCarWork({ car: v.id, kind: 'pump', pump: pm.id, n: liters, total: Math.max(0.6, liters * VEHICLE.pourPerL), verb: L('주유하는', 'Refueling') });
                  closeCarPanel();
                  return null;
                }}
                onFill={n => {
                  const pm = pumpNear(run.current.pumps, v.x, v.z);
                  if (!pm) return L('주유기 옆이 아니다', 'Not next to a gas pump');
                  closeCarPanel();
                  startFill(pm, n);
                  return null;
                }}
                onClose={closeCarPanel} />
              </Suspense>
            );
          })()}
          {panel === 'sleep' && (
            <SleepDialog now={clockText(clock.current.game)} fatigue={hud.fatigue} level={FATIGUE_LABEL[fatigueLevel(hud.fatigue)]} options={sleepOptions(clock.current.game)}
              recover={SLEEP.recoverPerHour} raid={run.current.raids.plan.state === 'coming'} onPick={until => startSleep(until)} onClose={() => setPanel(null)} />
          )}
          {paused && (
            <PauseDialog className="dz-pause" title={L('잠시 숨을 돌려요', 'Take a breather')} summary={L(`${sky.day}일차 ${sky.time} · ${hud.zone} · 허기 ${hud.hunger} · 갈증 ${hud.thirst} · 피로 ${hud.fatigue} · 쓰러뜨린 좀비 ${kills}`, `Day ${sky.day} ${sky.time} · ${zoneLabel(hud.zone)} · Hunger ${hud.hunger} · Thirst ${hud.thirst} · Fatigue ${hud.fatigue} · Zombies killed ${kills}`)} onResume={() => setPaused(false)} onHelp={() => setHelp(true)} onQuit={toMenu} quitLabel={L('저장하고 처음 화면으로', 'Save and return to title')}>
              <div className="dz-pause-save">
                <p role="status">
                  {saveStatus.state === 'saving' ? L('저장 중…', 'Saving…')
                    : saveStatus.state === 'blocked' ? L('더 새 버전의 저장이 있어 저장하지 않는다', 'A save from a newer version exists, not saving')
                    : saveStatus.state === 'failed' ? L(`저장하지 못했다${saveStatus.at ? ` · 마지막 저장 ${savedAtText(saveStatus.at)}` : ''}`, `Save failed${saveStatus.at ? ` · Last saved ${savedAtText(saveStatus.at)}` : ''}`)
                    : saveStatus.at ? L(`마지막 저장 ${savedAtText(saveStatus.at)} · ${playedText(clock.current.played)} 버팀`, `Last saved ${savedAtText(saveStatus.at)} · Survived ${playedText(clock.current.played)}`) : L('아직 저장하지 않았다', 'Not saved yet')}
                </p>
                <button type="button" className="dz-secondary" onClick={() => requestSave(true)} disabled={saveStatus.state === 'saving' || saveStatus.state === 'blocked' || !store.current}>
                  <FloppyDiskIcon size={16} weight="bold" aria-hidden="true" />{L('지금 저장', 'Save now')}
                </button>
                {coarse && <FullscreenButton />}
              </div>
              <div className="dz-pause-look">
                <DifficultyRow value={level} onPick={pickLevel} />
                <QualityPicker value={qualityChoice} level={qualityLabel} onPick={pickQuality} />
                <TextSizePicker value={textSize} onPick={pickTextSize} />
                <GuidePicker on={guideOn} onPick={pickGuide} />
                <LevelPicker title={L('배경 소리', 'Ambient sound')} value={ambience} onPick={pickAmbience} />
                <LevelPicker title={L('화면 흔들림', 'Screen shake')} value={shake} onPick={pickShake} />
              </div>
            </PauseDialog>
          )}
          {panel === 'bag' && <BagDialog ref={bagRef} bag={bag} near={near} coarse={coarse} equipment={equipment} player={player.current} quick={quickUi.map(q => q.item)} torch={run.current.torch} actions={bagActions} onClose={() => setPanel(null)} />}
          {panel === 'map' && (
            <MapDialog draw={(ctx, size, dpr) => {
              const p = player.current, inside = run.current.indoors.active;
              if (inside) drawInterior(ctx, size, dpr, inside, run.current.exp, p, true);
              // 10단계: 둘레(내 자리 가운데, MAP.nearRadius) 또는 전체(돌려 그린 월드가 다 들어가게 √2배).
              else {
                // 11단계: 찾은 차와 탄 차도 그린다.
                const r = run.current, extras = { regions: regionsSeen.current, districts: districtsSeen.current, safe: r.indoors.entered().filter(it => it.safe).map(it => it.def.door.stand), cars: mapCars(r.vehicles, r.driving, (x, z) => r.exp.isExplored(x, z)), mark, supply: r.supply.mark(clock.current.game, id => r.exp.status(id)), bosses: knownBosses(r.horde, regionsSeen.current, r.shelter.stage()), rescue: r.rescue.mark(r.horde.bossesDown) };
                const v = mapView();
                r.painter?.draw(ctx, size, dpr, v.center, v.radius, p, true, extras);
              }
            }}
              visited={visitedList} regions={regionList} entered={run.current.indoors.entered().map(it => it.def.id)} safe={run.current.indoors.entered().filter(it => it.safe).map(it => it.def.id)} bosses={knownBosses(run.current.horde, regionsSeen.current, run.current.shelter.stage()).map(b => b.region)} searched={searched} total={SEARCHABLE_ALL}
              marked={!!mark} onMark={run.current.indoors.active ? null : pickMark} onClearMark={() => setMark(null)}
              coarse={coarse} zoom={run.current.indoors.active ? null : mapZoom} onZoom={setMapZoom} onClose={() => setPanel(null)} />
          )}
          {panel === 'note' && note && <NoteDialog note={note} onClose={() => setPanel(null)} />}
          {over && !confirm && <DeathDialog {...over} lastSave={saveStatus.at} onLoad={() => void continueLatest()} onRestart={askNew} onQuit={toMenu} />}
          {escape?.shown && !confirm && <RescueDialog {...escape} onStay={stayBehind} onRestart={askNew} onQuit={toMenu} />}
        </>
      )}
      {help && <HelpDialog coarse={coarse} pad={padOn} onClose={() => setHelp(false)} />}
      {confirm === 'new' && (
        <ConfirmDialog title={L('새 탐험을 시작할까요?', 'Start a new run?')} confirmLabel={L('지우고 새로 시작', 'Erase and start new')} onConfirm={() => void confirmNew()} onCancel={() => setConfirm(null)}
          body={L(`지금 저장된 탐험${screen === 'menu' && saveInfo.status === 'ok' ?`(${summarize(saveInfo.data).zone}, ${clockText(saveInfo.data.time.clock)})` : ''}이 지워집니다. 되돌릴 수 없습니다.`, `Your saved run${screen === 'menu' && saveInfo.status === 'ok' ? ` (${zoneLabel(summarize(saveInfo.data).zone)}, ${clockText(saveInfo.data.time.clock)})` : ''} will be erased. This cannot be undone.`)}>
          <DifficultyRow value={newLevel} onPick={pickNewLevel} />
        </ConfirmDialog>
      )}
      {confirm === 'clear' && (
        <ConfirmDialog title={L('저장을 지울까요?', 'Clear the save?')} confirmLabel={L('저장 지우기', 'Clear save')} onConfirm={() => void confirmClear()} onCancel={() => setConfirm(null)}
          body={L('이 브라우저에 저장된 탐험이 지워집니다. 되돌릴 수 없습니다.', 'The run saved in this browser will be erased. This cannot be undone.')} />
      )}
    </main>
  );
}

/**
 * 화면 품질 고르기(13단계, 일시정지 창). 자동·낮음·보통·높음. 자동이면 지금 쓰는 단계를 함께 적는다.
 * 플랫폼 설정에 둔다(세이브와 따로라 저장을 지워도 남고, 세이브 형식은 그대로다).
 */
function QualityPicker({ value, level, onPick }: { value: QualityChoice; level: string | null; onPick: (c: QualityChoice) => void }) {
  return (
    <fieldset className="dz-quality">
      <legend>{L('화면 품질', 'Graphics quality')}{value === 'auto' && level ? <small>{L(` · 지금 ${level}`, ` · Now ${level}`)}</small> : null}</legend>
      <div className="dz-quality-row" role="radiogroup" aria-label={L('화면 품질', 'Graphics quality')}>
        {QUALITY_CHOICES.map(c => (
          <button key={c} type="button" role="radio" aria-checked={value === c} className="dz-quality-opt" onClick={() => onPick(c)}>{CHOICE_LABEL[c]}</button>
        ))}
      </div>
      <p>{L('자동은 휴대폰이면 보통, 컴퓨터면 높음으로 시작하고, 화면이 오래 끊기면 한 단계 낮춥니다. 낮음은 풀과 작은 그림자를 줄여 발열과 배터리를 아낍니다.', 'Auto starts at Medium on phones and High on computers, and drops one step if the screen stutters for long. Low cuts grass and small shadows to save heat and battery.')}</p>
    </fieldset>
  );
}

/** 글자 크기 고르기(일시정지 창). 고르면 바로 바뀌어 이 창의 글자로 견줘 볼 수 있다. */
function TextSizePicker({ value, onPick }: { value: TextSize; onPick: (t: TextSize) => void }) {
  return (
    <fieldset className="dz-quality">
      <legend>{L('글자 크기', 'Text size')}</legend>
      <div className="dz-quality-row" data-n="2" role="radiogroup" aria-label={L('글자 크기', 'Text size')}>
        {TEXT_SIZES.map(t => (
          <button key={t} type="button" role="radio" aria-checked={value === t} className="dz-quality-opt" onClick={() => onPick(t)}>{TEXT_SIZE_LABEL[t]}</button>
        ))}
      </div>
    </fieldset>
  );
}

/** 끔·작게·보통 고르기(일시정지 창): 배경 소리(33단계: 바람·비·음악, 효과음은 그대로)와 화면 흔들림(35단계). */
function LevelPicker({ title, value, onPick }: { title: string; value: AmbienceLevel; onPick: (a: AmbienceLevel) => void }) {
  return (
    <fieldset className="dz-quality">
      <legend>{title}</legend>
      <div className="dz-quality-row" data-n="3" role="radiogroup" aria-label={title}>
        {AMBIENCE_LEVELS.map(a => (
          <button key={a} type="button" role="radio" aria-checked={value === a} className="dz-quality-opt" onClick={() => onPick(a)}>{AMBIENCE_LABEL[a]}</button>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * 성능 표시(?perf)의 글자. 지난 프레임의 그리기 호출·삼각형은 three.js가 센 값(그림자 그리기 포함)이다.
 * main은 한 줄(FPS·프레임 시간·그리기 호출·삼각형·품질), more는 그 밖의 줄이다. 가로 휴대폰은 main만 보인다.
 */
function perfText(p: ReturnType<DeadZoneScene['perfStats']>): { main: string; more: string } {
  const f = p.frame;
  const k = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
  const q = p.quality;
  const main = L(`${f ? `FPS ${f.fps.toFixed(1)} · ${f.avg.toFixed(1)}ms` : 'FPS 재는 중'} · 그리기 ${p.calls} · 삼각형 ${k(p.triangles)} · 품질 ${q.label}`, `${f ? `FPS ${f.fps.toFixed(1)} · ${f.avg.toFixed(1)}ms` : 'Measuring FPS'} · Draws ${p.calls} · Tris ${k(p.triangles)} · Quality ${q.label}`);
  const more = [
    L(`${f ? `느린 5% ${f.p95.toFixed(1)}ms · ` : ''}픽셀 배율 ${p.pixelRatio} · 칸 ${p.chunks.shown}/${p.chunks.total}${q.choice === 'auto' ? ` · 자동${q.autoSteps ? ` ${q.autoSteps}단계 내림` : ''}` : ''}`, `${f ? `Slow 5% ${f.p95.toFixed(1)}ms · ` : ''}Pixel ratio ${p.pixelRatio} · Chunks ${p.chunks.shown}/${p.chunks.total}${q.choice === 'auto' ? ` · Auto${q.autoSteps ? ` down ${q.autoSteps}` : ''}` : ''}`),
    L(`덮개 ${k(p.cover.shown)} · 길가 칸 ${p.roadside.shown} · 가로등 ${p.lamps.lit}/${p.lamps.lamps} · 작물 ${k(p.crops.shown)} · 랜드마크 ${p.landmarks.shown}`, `Cover ${k(p.cover.shown)} · Roadside ${p.roadside.shown} · Lamps ${p.lamps.lit}/${p.lamps.lamps} · Crops ${k(p.crops.shown)} · Landmarks ${p.landmarks.shown}`),
  ];
  return { main, more: `\n${more.join('\n')}` };
}

const WEATHER_ICON: Record<WeatherKind, typeof SunIcon | null> = { clear: null, rain: CloudRainIcon, storm: CloudLightningIcon, fog: CloudFogIcon };
const PHASE_ICON: Record<DayPhase, typeof SunIcon> = { day: SunIcon, evening: SunHorizonIcon, night: MoonIcon };

/** 시계 칩(7단계): 미니맵 아래에 날짜·시각과 때, 오늘 밤 습격 사정(징후·경고·습격 중)을 한 줄로. */
function ClockChip({ sky }: { sky: Sky }) {
  const Icon = PHASE_ICON[sky.phase], Air = WEATHER_ICON[sky.weather];
  return (
    <p className="dz-clock" data-phase={sky.phase} role="status" aria-label={L(`${sky.day}일차 ${sky.time}, ${PHASE_LABEL[sky.phase]}, ${WEATHER_LABEL[sky.weather]}${sky.raid ? `, ${sky.raid}` : ''}`, `Day ${sky.day} ${sky.time}, ${PHASE_LABEL[sky.phase]}, ${WEATHER_LABEL[sky.weather]}${sky.raid ? `, ${sky.raid}` : ''}`)}>
      <span><Icon size={14} weight="fill" aria-hidden="true" />{L(`${sky.day}일차 `, `Day ${sky.day} `)}<b>{sky.time}</b>{Air && <Air className="dz-sky" size={15} weight="fill" aria-hidden="true" />}</span>
      {sky.raid && <em data-tone={sky.raidTone}><WarningCircleIcon size={13} weight="bold" aria-hidden="true" />{sky.raid}</em>}
    </p>
  );
}

/**
 * 처음 화면의 세이브 카드: 저장된 탐험의 요약(어디서, 얼마나 버텼는지, 언제 저장했는지)과 지우기.
 * 읽을 수 없거나 더 새 버전의 저장이면 그렇다고 알린다. 저장이 아예 막힌 브라우저면 미리 알린다.
 */
function SaveCard({ info, onClear }: { info: SaveInfo; onClear: () => void }) {
  if (info.status === 'checking') return null;
  if (info.status === 'none') {
    return info.persistent === false
      ? <p className="dz-savecard" data-tone="warn"><WarningCircleIcon size={22} weight="bold" aria-hidden="true" /><span><b>{L('이 브라우저는 저장을 막고 있어요', 'This browser is blocking saves')}</b>{L('탭을 닫으면 진행이 사라집니다. 시크릿 모드라면 일반 창에서 열어 주세요.', 'Progress is lost when you close the tab. In private mode, open the game in a normal window.')}</span></p>
      : null;
  }
  const clear = <button type="button" className="dz-link" onClick={onClear}>{L('저장 지우기', 'Clear save')}</button>;
  if (info.status === 'ok') {
    const s = summarize(info.data);
    return (
      <div className="dz-savecard">
        <FloppyDiskIcon size={22} weight="bold" aria-hidden="true" />
        <p>
          <b>{L(`저장된 탐험 · ${s.zone}`, `Saved run · ${zoneLabel(s.zone)}`)}</b>
          {s.clock !== undefined ? `${clockText(s.clock)} · ` : L(`${playedText(s.played)} 버팀 · `, `Survived ${playedText(s.played)} · `)}{L(`체력 ${s.health} · 가방 ${s.items}칸 · ${LEVELS[s.level].label}`, `Health ${s.health} · Bag ${s.items} slots · ${LEVELS[s.level].label}`)}
          <small>{L(`${savedAtText(s.savedAt)} 저장${info.recovered ? ' · 손상된 저장 대신 바로 전 저장을 불러옴' : ''}`, `Saved ${savedAtText(s.savedAt)}${info.recovered ? ' · Loaded the previous save in place of a damaged one' : ''}`)}</small>
        </p>
        {clear}
      </div>
    );
  }
  return (
    <div className="dz-savecard" data-tone="warn">
      <WarningCircleIcon size={22} weight="bold" aria-hidden="true" />
      {info.status === 'future'
        ? <p><b>{L('더 새 버전의 게임에서 만든 저장입니다', 'This save is from a newer version of the game')}</b>{L('페이지를 새로고침해 최신 게임을 받아 주세요. 지금 버전에서는 이 저장을 덮어쓰지 않습니다.', 'Reload the page to get the latest game. This version will not overwrite the save.')}</p>
        : <p><b>{L('저장을 읽을 수 없습니다', 'Cannot read the save')}</b>{L('저장 데이터가 손상되었습니다. 새 탐험을 시작하면 새로 저장합니다.', 'The save data is damaged. Starting a new run saves afresh.')}</p>}
      {clear}
    </div>
  );
}

/** 계기판 오른쪽 위(미니맵 아래)의 저장 표시: 저장 중, 마지막 저장 시각, 실패. 저장한 적이 없으면 숨긴다. */
function SaveChip({ status }: { status: SaveStatus }) {
  if (status.state === 'idle' && !status.at) return null;
  const bad = status.state === 'failed' || status.state === 'blocked';
  const label = status.state === 'saving' ? L('저장 중…', 'Saving…') : status.state === 'failed' ? L('저장 실패', 'Save failed') : status.state === 'blocked' ? L('저장 꺼짐', 'Saving off')
    : status.at ? L(`저장 ${savedAtText(status.at)}`, `Saved ${savedAtText(status.at)}`) : '';
  return (
    <p className="dz-save" data-state={status.state} role="status" aria-live="polite">
      {bad ? <WarningCircleIcon size={14} weight="bold" aria-hidden="true" /> : <FloppyDiskIcon size={14} weight="bold" aria-hidden="true" />}
      <span>{label}</span>
    </p>
  );
}

/**
 * 건설 창(6단계): 위에 가방의 재료 수와 지금 고른 것의 판정(못 놓는 까닭), 아래에 구조물 여섯, 시설 셋(18단계)과 차고, 전기로 지키는 둘(40단계), 작업대에서 만든 것(가진 것만), 철거.
 * 구조물마다 드는 재료를 보이고, 모자란 재료는 붉게 적는다. PC는 숫자 키, 휴대폰은 갈래(벽·방어·시설)를 고르고 눌러서 고른다.
 */
function BuildBar({ ui, bag, stores, materials, stage, count, cap, coarse, onPick, onRotate, onClose }: {
  ui: BuildUi; bag: Bag; /** 쉘터 창고들: 모자란 재료가 여기 있으면 알린다(41단계). */ stores: readonly Bag[]; materials: Stack[]; stage: number; count: number; cap: number; coarse: boolean; onPick: (k: BuildPick) => void; onRotate: () => void; onClose: () => void;
}) {
  const have = (item: Stack['item']) => countItem(bag, item);
  const kits = KIT_ORDER.filter(k => have(kitOf(k)!) > 0 || ui.kind === k);
  const keyOf = (k: BuildPick) => Object.keys(BUILD_KEYS).find(c => BUILD_KEYS[c] === k)?.replace(/^(Digit|Key)/, '');
  const picked = ui.kind === 'demolish' ? null : STRUCTURES[ui.kind];
  // 늘 보이는 재료 셋에 없는 것(천·경첩)은 그것이 드는 시설을 골랐을 때만 덧붙인다.
  const extra = picked && !kitOf(ui.kind as StructureKind) ? picked.cost.filter(c => !BUILD_MATERIALS.includes(c.item)).map(c => ({ item: c.item, n: have(c.item) })) : [];
  const next = SHELTER_STAGES[stage + 1];
  const [group, setGroup] = useState(() => BUILD_GROUPS.find(g => g.kinds.includes(ui.kind as StructureKind))?.id ?? 'wall');
  const all: BuildPick[] = [...STRUCTURE_ORDER, ...YARD_ORDER, ...GUARD_ORDER, ...kits, 'demolish'];
  const shown = coarse ? all.filter(k => BUILD_GROUPS.find(g => g.id === group)!.kinds.includes(k as StructureKind)) : all;
  // 재료가 모자라 못 짓는데 창고에는 있으면 가지러 가라고 알린다.
  const away = ui.ok || !picked ? [] : missingItems(bag, picked.cost).map(c => ({ item: c.item, n: stores.reduce((n, b) => n + countItem(b, c.item), 0) })).filter(c => c.n > 0);
  return (
    <section className="dz-buildbar" aria-label={L('건설', 'Build')}>
      <header>
        <p className="dz-build-mats" aria-label={L('가방의 재료', 'Materials in bag')}>
          {[...materials, ...extra].map(m => <span key={m.item}>{ITEMS[m.item].name} <b>{m.n}</b></span>)}
        </p>
        <p className="dz-build-stage">
          {L(`쉘터 ${stage}단계 `, `Shelter stage ${stage} `)}<b>{count}/{cap}</b>{next && <small>{L(`다음 단계: ${next.need}`, `Next stage: ${next.need}`)}</small>}
        </p>
        <p className="dz-build-state" data-ok={ui.ok || undefined} role="status" aria-live="polite">
          {ui.ok ? <CheckIcon size={14} weight="bold" aria-hidden="true" /> : <WarningCircleIcon size={14} weight="bold" aria-hidden="true" />}
          {ui.kind === 'demolish' ? ui.reason : ui.ok ? L(`${picked!.name} · 놓을 수 있다`, `${picked!.name} · Can place`) : ui.reason || L('놓을 자리를 고르자', 'Pick a spot')}{away.length > 0 && L(` · 창고에 ${costText(away)}`, ` · In storage: ${costText(away)}`)}
        </p>
        {!coarse && (
          <p className="dz-build-keys">
            <kbd>R</kbd>{L('돌리기 ', 'Rotate ')}<kbd>{L('클릭', 'Click')}</kbd>{ui.kind === 'demolish' ? L('철거', 'Demolish') : L('설치', 'Place')}
            <button type="button" className="dz-link" onClick={onRotate}><ArrowClockwiseIcon size={14} weight="bold" aria-hidden="true" />{L('돌리기', 'Rotate')}</button>
            <button type="button" className="dz-link" onClick={onClose}><XIcon size={14} weight="bold" aria-hidden="true" />{L('닫기 ', 'Close ')}<kbd>Esc</kbd></button>
          </p>
        )}
      </header>
      {/* 철거하다 갈래를 누르면 다시 짓기로 돌아간다: 놓는 줄 알고 누른 단추가 철거하지 않게. */}
      {coarse && (
        <div className="dz-build-groups" role="group" aria-label={L('갈래', 'Groups')}>
          {BUILD_GROUPS.map(g => <button key={g.id} type="button" aria-pressed={group === g.id} onClick={() => { setGroup(g.id); if (ui.kind === 'demolish') onPick(g.kinds[0]); }}>{g.label}</button>)}
          <button type="button" data-k="demolish" aria-pressed={ui.kind === 'demolish'} onClick={() => onPick('demolish')}><TrashIcon size={16} weight="bold" aria-hidden="true" />{L('철거', 'Demolish')}</button>
        </div>
      )}
      <ul>
        {shown.map(k => {
          const Icon = BUILD_ICON[k], info = k === 'demolish' ? null : STRUCTURES[k], kit = info && k !== 'demolish' ? kitOf(k) : null;
          const short = info ? info.cost.some(c => have(c.item) < c.n) : false;
          return (
            <li key={k}>
              <button type="button" aria-pressed={ui.kind === k} data-k={k === 'demolish' ? k : undefined} data-short={short || undefined} onClick={() => onPick(k)}
                aria-label={info ? L(`${info.name}, ${kit ? `${have(kit)}개 가지고 있다` : costText(info.cost)}, 내구도 ${info.maxHp}${short ? ', 재료 모자람' : ''}`, `${info.name}, ${kit ? `have ${have(kit)}` : costText(info.cost)}, durability ${info.maxHp}${short ? ', not enough materials' : ''}`) : L('철거', 'Demolish')}>
                {!coarse && <kbd>{keyOf(k)}</kbd>}
                <Icon size={coarse ? 22 : 24} weight="duotone" aria-hidden="true" />
                <span>{info ? info.name : L('철거', 'Demolish')}</span>
                {kit ? <small><i data-short={short || undefined}>{L(`${have(kit)}개 있음`, `Have ${have(kit)}`)}</i></small> : info ? (
                  <small>{info.cost.map(c => <i key={c.item} data-short={have(c.item) < c.n || undefined}>{ITEMS[c.item].name} {c.n}</i>)}</small>
                ) : <small><i>{L('반 돌려받기', 'Half refund')}</i></small>}
              </button>
            </li>
          );
        })}
      </ul>
      {picked && <p className="dz-build-desc">{picked.desc} <small>{L(`내구도 ${picked.maxHp}`, `Durability ${picked.maxHp}`)}</small></p>}
    </section>
  );
}

/**
 * 퀵슬롯(8단계): 아래 가운데 세 칸. 칸마다 그림·수(여럿이면)·내구도 막대, 든 무기는 앰버 테두리. PC는 칸 위에 키(1·2·3).
 * 누르면 고른다(무기는 꺼내 들고, 먹을 것은 쓴다). 빈 칸은 점선.
 */
function QuickBar({ slots, flash, coarse, kbd, onPick }: { slots: QuickUi[]; flash: { i: number; key: number } | null; coarse: boolean; kbd: (k: string) => string; onPick: (i: number) => void }) {
  return (
    <ol className="dz-quick" aria-label={L('퀵슬롯', 'Quick slots')}>
      {slots.map((q, i) => {
        // 휴대폰의 빈 칸은 옅은 자리만 남긴다(34단계). 빼면 옆 칸이 손가락 밑에서 밀려 다른 것을 누른다.
        if (coarse && !q.item) return <li key={i} className="dz-qgap" aria-hidden="true" />;
        const name = q.item ? ITEMS[q.item].name : '';
        return (
          <li key={i}>
            <button type="button" className="dz-qslot" data-held={q.held || undefined} data-empty={q.item ? undefined : ''} key={flash?.i === i ? flash.key : undefined} data-flash={flash?.i === i || undefined}
              aria-label={q.item ? L(`퀵슬롯 ${i + 1}: ${name}${q.n > 1 ? ` ${q.n}개` : ''}${q.held ? (itemInfo(q.item).torch ? ', 켜짐' : ', 들고 있음') : ''}`, `Quick slot ${i + 1}: ${name}${q.n > 1 ? ` ×${q.n}` : ''}${q.held ? (itemInfo(q.item).torch ? ', on' : ', held') : ''}`) : L(`퀵슬롯 ${i + 1}: 비었음`, `Quick slot ${i + 1}: empty`)}
              {...tapHandlers(() => onPick(i))}>
              {!coarse && <kbd>{kbd(String(i + 1))}</kbd>}
              {q.item ? <ItemIcon item={q.item} size={coarse ? 26 : 28} /> : <span className="dz-qplus" aria-hidden="true">+</span>}
              {q.item && q.n > 1 && <b>{q.n}</b>}
              {q.wear !== null && <i style={{ transform: `scaleX(${q.wear})` }} data-low={q.wear <= 0.25 || undefined} aria-hidden="true" />}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** 던지기 칸(39단계): 던질 것이 있을 때만. 누르면 겨누고, 다시 누르면 다음 것, 한 바퀴 돌면 거둔다(PC는 G). */
function ThrowSlot({ item, n, held, coarse, kbd, onPress }: { item: ThrowId; n: number; held: boolean; coarse: boolean; kbd: (k: string) => string; onPress: () => void }) {
  return (
    <button type="button" className="dz-qslot dz-throw" data-held={held || undefined} aria-pressed={held} aria-label={L(`던지기: ${ITEMS[item].name} ${n}개`, `Throw: ${ITEMS[item].name} ×${n}`)} {...tapHandlers(onPress)}>
      {!coarse && <kbd>{kbd('G')}</kbd>}
      <ItemIcon item={item} size={coarse ? 26 : 28} />
      <b>{n}</b>
    </button>
  );
}

/** 치료 칸(31단계): 퀵슬롯 옆. 지금 쓰면 알맞은 약과 그 수. 누르면 쓴다(PC는 H). */
function HealSlot({ item, n, ready, busy, coarse, kbd, onPress }: { item: ItemId; n: number; ready: boolean; busy: boolean; coarse: boolean; kbd: (k: string) => string; onPress: () => void }) {
  return (
    <button type="button" className="dz-qslot dz-heal" data-ready={ready || undefined} data-busy={busy || undefined} aria-label={L(`치료: ${ITEMS[item].name}${n > 1 ? ` ${n}개` : ''}${ready ? '' : ', 지금은 쓸 일이 없음'}`, `Heal: ${ITEMS[item].name}${n > 1 ? ` ×${n}` : ''}${ready ? '' : ', not needed now'}`)} {...tapHandlers(onPress)}>
      {!coarse && <kbd>{kbd('H')}</kbd>}
      <ItemIcon item={item} size={coarse ? 26 : 28} />
      {n > 1 && <b>{n}</b>}
    </button>
  );
}

/** 든 총(8단계, PC): 이름, 탄창/최대, 예비 탄, 재장전 막대. 탄이 적으면 앰버, 비면 붉게 "R 재장전". */
function AmmoPanel({ gun, bar }: { gun: GunUi; bar: React.RefObject<HTMLSpanElement | null> }) {
  return (
    <div className="dz-ammo" data-state={gun.state} data-reloading={gun.reloading || undefined} role="status" aria-label={L(`${gun.name} 탄창 ${gun.mag}/${gun.max}, 예비 ${gun.reserve}${gun.reloading ? ', 재장전 중' : ''}`, `${gun.name} magazine ${gun.mag}/${gun.max}, reserve ${gun.reserve}${gun.reloading ? ', reloading' : ''}`)}>
      <WeaponGlyph item={gun.id as ItemId} size={30} />
      <p>
        <small>{gun.name}{gun.auto ? L(' · 연사', ' · Auto') : ''}</small>
        <span><b>{gun.mag}</b>/{gun.max}<em>{L(`예비 ${gun.reserve}`, `Reserve ${gun.reserve}`)}</em></span>
      </p>
      {gun.reloading ? <small className="dz-ammo-note">{L('재장전 중', 'Reloading')}</small>
        : gun.state === 'empty' ? <small className="dz-ammo-note"><kbd>R</kbd>{gun.reserve ? L('재장전', 'Reload') : L('탄 없음', 'No ammo')}</small>
        : gun.state === 'low' && gun.reserve ? <small className="dz-ammo-note"><kbd>R</kbd>{L('재장전', 'Reload')}</small> : null}
      <i aria-hidden="true"><span ref={bar} /></i>
    </div>
  );
}

/** 든 근접 무기(28단계, PC): 이름과 내구도. 퀵슬롯에 없는 무기를 들어도 무엇을 들었고 얼마나 닳았는지 보인다. */
function MeleePanel({ eq }: { eq: Equipment }) {
  const max = eq.weapon ? maxDurability(eq.weapon) : 0, left = eq.weapon && max ? durabilityOf(eq.weapon, eq.wear) : 0, k = max ? left / max : 1;
  return (
    <div className="dz-ammo dz-melee" data-state={k <= 0.25 ? 'low' : 'ok'}>
      {eq.weapon ? <WeaponGlyph item={eq.weapon} size={30} /> : <HandFistIcon size={26} weight="fill" aria-hidden="true" />}
      <p>
        <small>{eq.weapon ? itemInfo(eq.weapon).name : L('맨주먹', 'Bare hands')}</small>
        {max > 0 && <span>{L(`내구도 ${Math.ceil(left)}/${max}`, `Durability ${Math.ceil(left)}/${max}`)}</span>}
      </p>
    </div>
  );
}

/** 상자는 누르고 있어야 열리므로(27단계) 누를 때와 뗄 때를 따로 받는다. */
interface TouchInteract { label: string; icon: TouchIcon; onPress: () => void; onRelease: () => void }
type TouchIcon = 'hand' | 'note' | 'lock' | 'tool' | 'box' | 'ladder' | 'bed' | 'door' | 'car' | 'fuel' | 'stop';
const TOUCH_ICON: Partial<Record<PromptAction, TouchIcon>> = {
  read: 'note', locked: 'lock', repair: 'tool', rebuild: 'tool', open: 'box', climb: 'ladder', descend: 'ladder', sleep: 'bed',
  use: 'stop', enter: 'door', exit: 'door', doorOpen: 'door', doorClose: 'door', unlock: 'lock', force: 'tool', barred: 'lock',
  board: 'car', carUnlock: 'lock', carForce: 'tool', carLocked: 'lock', carWork: 'tool', fill: 'fuel', siphon: 'fuel', craft: 'tool', radio: 'tool', escape: 'door', filter: 'tool', refuel: 'fuel',
};
/** 건설 모드의 휴대폰 버튼: 설치(철거), 돌리기, 닫기. ok가 아니면 설치 버튼을 흐리게(누르면 왜 안 되는지 알린다). */
interface TouchBuild { onPlace: () => void; onRotate: () => void; onClose: () => void; ok: boolean; demolish: boolean }

/**
 * 휴대폰: 왼쪽 아래 가상 조이스틱으로 이동, 오른쪽 아래 버튼으로 공격·달리기·뒤지기. 공격 버튼이 구석에 서고 달리기·재장전·조준이
 * 그 둘레에 활 모양으로 선다(34단계, 자리는 touch.css). 건설 모드에서는 공격·달리기
 * 대신 설치·돌리기·닫기 버튼이 선다(6단계). 창고·감시탑을 고칠 수 있으면 손 버튼 옆에 수리 버튼이 선다.
 */
function TouchControls({ stick, stickRunning, onStickRun, active, winded, running, onRun, onAttack, tired, toss, near, onTake, interact, alt, build, weapon, gun, reloadBar, onReload, sighting, onSight, onFire }: {
  stick: React.RefObject<{ x: number; y: number }>; stickRunning: boolean; onStickRun: (on: boolean) => void; active: boolean; winded: boolean; running: boolean; onRun: (on: boolean) => void; onAttack: () => void; tired: boolean;
  /** 28단계: 발밑에 고를 것이 여럿이면 그 목록(손 버튼 대신). */
  near: readonly NearRow[] | null; onTake: (id: string) => void;
  interact: TouchInteract | null; alt: { label: string; onPress: () => void } | null; build: TouchBuild | null; weapon: string;
  /** 8단계: 든 총(없으면 근접), 재장전 막대, 재장전 버튼, 발사 버튼을 누르고·끌고·뗄 때. */
  gun: GunUi | null; reloadBar: React.RefObject<HTMLSpanElement | null>; onReload: () => void;
  /** 21단계: 조준을 켜 두었는가와 켜고 끄기. */
  sighting: boolean; onSight: () => void;
  /** far: 끈 정도(0~1). 던질 때 거리가 된다(39단계). */
  onFire: { down: () => void; aim: (dir: number | null, far: number) => void; up: (fire: boolean) => void };
  /** 39단계: 던지려고 겨누는 것. */
  toss: ThrowId | null;
}) {
  /** 발사 버튼을 누른 자리와 끌었는지(8단계). 끈 방향이 조준 방향이 된다. */
  const fireAt = useRef<{ x: number; y: number; id: number; dragged: boolean } | null>(null);
  const [aimKnob, setAimKnob] = useState<{ x: number; y: number } | null>(null);
  // 던질 때는 끈 거리가 던지는 거리라, 더 멀리까지 끌어 잘게 맞춘다.
  const AIM_DRAG = 14, AIM_RANGE = toss ? 84 : 46;
  const fireDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (!gun && !toss) { onAttack(); return; }
    e.currentTarget.setPointerCapture(e.pointerId);
    fireAt.current = { x: e.clientX, y: e.clientY, id: e.pointerId, dragged: false };
    onFire.down();
  };
  const fireMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const f = fireAt.current;
    if ((!gun && !toss) || !f || f.id !== e.pointerId) return;
    let dx = e.clientX - f.x, dy = e.clientY - f.y;
    const len = Math.hypot(dx, dy);
    if (len < AIM_DRAG && !f.dragged) return;
    f.dragged = true;
    // 화면에서 끈 방향을 월드 방향으로(이동 조이스틱과 같은 바꿈: 카메라가 돌아 있다).
    const w = screenToWorld(dx / (len || 1), dy / (len || 1), CAMERA.yaw);
    onFire.aim(Math.atan2(w.x, w.z), Math.min(1, Math.max(0.12, (len - AIM_DRAG) / (AIM_RANGE - AIM_DRAG))));
    if (len > AIM_RANGE) { dx = (dx / len) * AIM_RANGE; dy = (dy / len) * AIM_RANGE; }
    setAimKnob({ x: dx, y: dy });
  };
  const fireUp = (e: React.PointerEvent<HTMLButtonElement>, cancel = false) => {
    const f = fireAt.current;
    if (!f || f.id !== e.pointerId) return;
    fireAt.current = null;
    setAimKnob(null);
    onFire.up(!cancel);
  };
  const Icon = { note: NoteIcon, lock: LockIcon, tool: WrenchIcon, box: WarehouseIcon, ladder: LadderIcon, hand: HandGrabbingIcon, bed: BedIcon, door: DoorIcon, car: CarIcon, fuel: GasPumpIcon, stop: XIcon }[interact?.icon ?? 'hand'];
  return (
    <div className="dz-touch" data-build={build ? '' : undefined}>
      <TouchStick stick={stick} running={stickRunning} onRun={onStickRun} active={active} winded={winded} />
      {build ? (
        <div className="dz-pad">
            <button type="button" className="dz-run" {...tapHandlers(build.onRotate)}><ArrowClockwiseIcon size={22} weight="bold" aria-hidden="true" />{L('돌리기', 'Rotate')}</button>
            <button type="button" className="dz-reload" data-at="close" {...tapHandlers(build.onClose)}><XIcon size={20} weight="bold" aria-hidden="true" />{L('닫기', 'Close')}</button>
            <button type="button" className="dz-attack dz-place" data-tired={!build.ok || undefined} {...tapHandlers(build.onPlace)}>
              {build.demolish ? <TrashIcon size={30} weight="bold" aria-hidden="true" /> : <HammerIcon size={30} weight="bold" aria-hidden="true" />}{build.demolish ? L('철거', 'Demolish') : L('설치', 'Place')}
            </button>
        </div>
      ) : (
      <>
        {near && <NearList rows={near} onTake={onTake} />}
        {(interact || alt) && (
          <div className="dz-acts">
            {alt && <button type="button" className="dz-act dz-alt" {...tapHandlers(alt.onPress)}>{alt.label === L('차량', 'Vehicle') ? <CarIcon size={22} weight="bold" aria-hidden="true" /> : <WrenchIcon size={22} weight="bold" aria-hidden="true" />}{alt.label}</button>}
            {interact && (
              <button type="button" className="dz-act" {...tapHandlers(interact.onPress)} onPointerUp={interact.onRelease} onPointerCancel={interact.onRelease} onContextMenu={e => e.preventDefault()}>
                <Icon size={26} weight="bold" aria-hidden="true" />{interact.label}
              </button>
            )}
          </div>
        )}
        <div className="dz-pad">
            {gun && (
              <button type="button" className="dz-reload" data-at="sight" aria-pressed={sighting} {...tapHandlers(onSight)}>
                <CrosshairSimpleIcon size={20} weight="bold" aria-hidden="true" />{L('조준', 'Aim')}
              </button>
            )}
            {gun && (
              <button type="button" className="dz-reload" data-state={gun.state} data-reloading={gun.reloading || undefined} {...tapHandlers(onReload)} aria-label={gun.reloading ? L('재장전 중', 'Reloading') : L('재장전', 'Reload')}>
                <ArrowCounterClockwiseIcon size={20} weight="bold" aria-hidden="true" />{gun.reloading ? L('장전 중', 'Reloading') : L('재장전', 'Reload')}
                <i aria-hidden="true"><span ref={reloadBar} /></i>
              </button>
            )}
            <button type="button" className="dz-run" aria-pressed={running} data-tired={winded || undefined} {...tapHandlers(() => onRun(!running))}>
              <PersonSimpleRunIcon size={22} weight="bold" aria-hidden="true" />{L('달리기', 'Run')}
            </button>
          {/* 근접: 누르는 순간 휘두른다(손을 뗄 때까지 기다리지 않게). 키보드로 눌러도 된다. */}
          {/* 숨이 모자라면 흐려지지만 누를 수는 있다(누르면 숨소리와 막대 흔들림으로 왜 안 되는지 알린다). */}
          {/* 총(8단계): 버튼을 끌면 그쪽을 겨눈다(화면에 조준 표시). 권총·산탄총은 손을 뗄 때, 소총은 누르는 동안 쏜다. */}
          {/* 끌지 않고 톡 누르면 사거리 안의 보이는 가장 가까운 좀비를 겨눈다. */}
          <button type="button" className="dz-attack" data-gun={toss ? 'ok' : gun ? gun.state : undefined} data-toss={toss ? '' : undefined} data-tired={(!toss && tired) || undefined} data-aiming={aimKnob ? '' : undefined}
            aria-label={toss ? L(`${ITEMS[toss].name} 던지기`, `Throw ${ITEMS[toss].name}`) : gun ? L(`${gun.name} 쏘기, 탄창 ${gun.mag}/${gun.max}`, `Fire ${gun.name}, magazine ${gun.mag}/${gun.max}`) : tired ? L('공격(숨이 참)', 'Attack (winded)') : undefined}
            onPointerDown={fireDown} onPointerMove={fireMove} onPointerUp={e => fireUp(e)} onPointerCancel={e => fireUp(e, true)}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onAttack(); } }}>
            {toss ? <ItemIcon item={toss} size={28} /> : <WeaponGlyph item={weapon as ItemId | 'fists'} size={34} />}{toss ? L('던지기', 'Throw') : gun ? <span className="dz-fire-ammo"><b>{gun.mag}</b>/{gun.reserve}</span> : L('공격', 'Attack')}
            {aimKnob && <i className="dz-aim-knob" style={{ transform: `translate(${aimKnob.x}px, ${aimKnob.y}px)` }} aria-hidden="true" />}
          </button>
        </div>
      </>
      )}
    </div>
  );
}
