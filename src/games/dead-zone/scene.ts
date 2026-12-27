import * as T from 'three';
import { CAMERA, FACILITY, INDOOR, RENDER } from './config';
import type { TurretView } from './guard';
import { TOWN_HALF } from './regions';
import type { Throws } from './throwables';
import type { Player } from './engine';
import type { GunId } from './guns';
import type { ShotTrace } from './horde';
import type { Equipment } from './inventory';
import { dressSurvivor, makeSurvivor, MUZZLE, SUPPRESSOR_LENGTH, poseSurvivor, type HeldId, type HoldPose, type Survivor } from './survivor';
import { BED, type Solid, type World } from './world';
import type { Roof } from './regionWorld';
import { Chunks } from './art/chunks';
import { sizeOf } from './elementSize';
import { booth, canopyPost, chainFence, clearRegionArt, container, dish, generator, picnic, pump, regionBuilding, REGION_BUILDING_KINDS, roofMesh, signpost, tank, tent, truck } from './art/regionArt';
import { overcast, zombieLift, type Light } from './daynight';
import { eyeGlow, murk } from './flashlight';
import { TorchLight } from './art/torch';
import { LightRig, pickSet, viewRadius, WARM_BATCHES } from './art/lights';
import { buildingTextures, house, office, shed, shelterPanes, shop, store, tower, warehouse, type BuildingTextures } from './art/buildings';
import { ExteriorDoors } from './art/interior';
import type { InteriorView } from './art/interiorView';

/** 실내 그림 모듈(10단계 코드 분할: 첫 묶음에서 빼고 판을 시작한 뒤 불러 둔다). */
type InteriorArt = typeof import('./art/interiorView');
import { BUILDINGS, type BuildingDef, type BuildingId } from './interiors';
import type { Indoors } from './indoor';
import { buildGround, buildPavement, buildRoadLines, buildSidewalks, surfaceAt } from './art/ground';
import { trimShadow } from './art/shadowCull';
import { castShadows, clearMaterials, mergeStatic, PALETTE } from './art/kit';
import { buildContact } from './art/contact';
import { clearSurface, indoorDay, leafWindow, surfaceDetail, weathered, wetness } from './art/surface';
import { barrel, barrier, bin, cot, crate, dumpster, fence, log, pallet, pole, rubble, sandbags, vehicle, wall, woodpile } from './art/props';
import { buildDecals, buildNature } from './art/scatter';
import { GroundLayer, type Lying } from './art/items';
import { LootLayer } from './art/loot';
import type { LootStatus } from './explore';
import type { Lootable } from './loot';
import { FxLayer } from './art/fx';
import { StructureLayer } from './art/structures';
import { MistLayer } from './art/mist';
import { RainLayer } from './art/weather';
import { SupplyLayer } from './art/supplyArt';
import { ThrowLayer, type ThrowAim } from './art/throwArt';
import { RescueLayer, type RescueView } from './art/rescueArt';
import { TelegraphLayer } from './art/telegraph';
import type { Telegraph } from './boss';
import type { Structure, StructureKind } from './shelter';
import { ZombieLayer } from './art/zombie';
import type { Zombie } from './zombies';
import type { VehicleLayer } from './art/vehicleArt';
import type { SupplyNow } from './supply';
import type { Vehicle } from './vehicles';
import { AutoQuality, autoLevel, FrameMeter, lowerLevel, QUALITY, ShadowPace, type QualityChoice, type QualityLevel, type QualityProfile } from './quality';
import { coverPlan, dressingAvoid, roadsidePlan, streetLamps } from './dressing';
import { CoverLayer, RoadsideLayer, StreetLights } from './art/dressing';
import { districtProp, FieldLayer } from './art/districtArt';
import { industrialProp, industrialReach, TrackLayer } from './art/industrialArt';
import { woodlandProp } from './art/woodlandArt';
import { heliProp } from './art/heliArt';
import { suburbProp } from './art/suburbArt';
import { LandmarkLayer } from './art/landmarks';
import { DISTRICT_FIELDS, DISTRICT_TRACKS } from './districtWorld';

/** 들어갈 수 있는 건물인가(9단계): 출입문이 그 건물 남쪽 벽 위에 있다. 문짝은 따로 그려 여닫는다. */
const enterable = (s: Solid) => BUILDINGS.some(b => Math.abs(b.door.x - s.x) <= (s.w ?? 0) / 2 && Math.abs(b.door.z - (s.z + (s.d ?? 0) / 2)) < 0.1);

/** 카메라와 플레이어 사이에 서면 반투명해지는 높은 물체(10단계: 지역 건물도). */
/** 쉘터 등불의 빛이 닿는 거리(m). 발전기가 돌면 FACILITY.generator.lampReach로 늘어난다. */
const LAMP_REACH = 12;
const OCCLUDERS = new Set<Solid['kind']>(['house', 'shelter', 'store', 'tower', 'shed', 'shop', 'warehouse', 'office', ...REGION_BUILDING_KINDS, 'barn', 'depot', 'silo', 'overpass', 'boxcar', 'church', 'steeple', 'ruin', 'school']);
/** 가림 물체인가. 컨테이너는 두 단(높이 4m 넘음)만: 한 단은 몸 높이라 가리지 않고, 수가 많아 따로 합치면 그리기 호출이 는다. */
const occludes = (s: Solid) => OCCLUDERS.has(s.kind) || (s.kind === 'container' && (s.h ?? 0) > 4);

/** 총마다 총구 불꽃의 크기. */
const FLASH: Record<GunId, number> = { pistol: 0.7, shotgun: 1.3, rifle: 0.85, smg: 0.6, hunter: 1.15, marksman: 1 };

/**
 * 흐려질 수 있는 재질(42단계). 또렷할 때는 불투명한 것과 함께 먼저 그려 뒤에 가린 땅을 셈하지 않게 하고, 흐려지는 동안에만
 * 투명한 것으로 옮긴다. 섞는 식을 직접 적어 두면 transparent를 바꿔도 셰이더를 다시 짓지 않는다.
 */
function fadable(m: T.Material) {
  m.blending = T.CustomBlending;
  m.blendSrc = T.SrcAlphaFactor; m.blendDst = T.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = T.OneFactor; m.blendDstAlpha = T.OneMinusSrcAlphaFactor;
}

/** 건물 안의 해 방향(남남서쪽 높이). 시각을 따르면 아침저녁에 방이 통째로 벽 그림자에 들어 가구가 읽히지 않는다. */
const INDOOR_SUN = [-0.279, 0.836, 0.474] as const;

/**
 * 3D 장면. 월드 데이터를 받아 한 번 짓고, 매 프레임 플레이어 자세·카메라·해만 옮긴다.
 *
 * 그리는 비용: 건물·차·울타리 같은 정적 물체는 재질별로 합쳐(건물은 건물마다) 그리기 호출을 줄이고,
 * 나무·잡초·쓰레기·바닥 자국은 종류마다 InstancedMesh 하나로 그린다. 그림자는 해(밤에는 달)가 드리우고(품질 높음은 손전등도),
 * 그림자 범위는 플레이어 둘레만 잡아 해와 함께 옮긴다. 작은 소품과 바닥 자국은 그림자를 드리우지 않는다.
 */
/** 월드를 지을 때 한 번에 쓰는 시간(ms). 이보다 길면 화면이 끊겨 보이고, 짧으면 쉬는 횟수만 늘어 전체가 느려진다. */
const BUILD_SLICE = 24;

export class DeadZoneScene {
  readonly renderer: T.WebGLRenderer;
  readonly scene = new T.Scene();
  readonly camera = new T.PerspectiveCamera(CAMERA.fov, 1, 1, 220);
  private readonly sun = new T.DirectionalLight('#fff1dc', 2.1);
  private readonly hemi = new T.HemisphereLight('#d9dfdb', '#4f5044', 1.75);
  private readonly fill = new T.DirectionalLight('#c9d4dc', 0.45);
  /**
   * 밤의 빛(7단계): 생존자 둘레의 약한 빛(눈이 어둠에 익은 만큼, 15단계에서 줄였다)과 쉘터 집의 등불 둘, 앞을 비추는
   * 손전등(15단계, art/torch.ts). 그림자는 드리우지 않는다.
   * 이 조명들은 장면에 넣지 않고 조명 모으기(rig, art/lights.ts)에 맡긴다: 켜진 것 가운데 가까운 몇 개만 진짜 조명이 된다.
   */
  private readonly lantern = new T.PointLight('#e6d3b4', 0, 15, 1.2);
  private torch!: TorchLight;
  private readonly rig: LightRig;
  /** 새 재질이 생겨 지금 쓰지 않는 조명 구성의 셰이더를 미리 지어야 하면, 지을 때까지 남은 시간(초). */
  private warmIn: number | null = null;
  private readonly lamps: { light: T.PointLight; glow: T.MeshStandardMaterial }[] = [];
  /** 발전기의 작업등(18단계)과, 지금 전기가 들어오는가. */
  private readonly workLamp = new T.PointLight('#ffe0a8', 0, 17, 1.1);
  private powered = false;
  private lampLevel = -1;
  private survivor!: Survivor;
  private reticle!: T.Group;
  private readonly focus = new T.Vector3();
  private readonly ray = new T.Raycaster();
  private readonly ground = new T.Plane(new T.Vector3(0, 1, 0), 0);
  private readonly hit = new T.Vector3();
  private surface!: (x: number, z: number) => number;
  private width = 0;
  private height = 0;
  private placed = false;
  private loot!: LootLayer;
  private lying!: GroundLayer;
  private zombies!: ZombieLayer;
  private fx!: FxLayer;
  private structures!: StructureLayer;
  /**
   * 차(11단계): 차 그림, 그릴 차 목록, 타고 있는 차(카메라가 차를 따라가고 생존자는 감춘다), 빠르기에 따른
   * 카메라 거리 배율(빠를수록 조금 물러서 앞을 더 보인다).
   */
  /** 차 그림(11단계). 처음 화면을 가볍게 하려고 따로 묶어 뒤에서 받는다. 오기 전에는 차가 안 보일 뿐 판정·운전은 된다. */
  private cars: VehicleLayer | null = null;
  private carList: readonly Vehicle[] = [];
  private driving: Vehicle | null = null;
  private speedZoom = 1;
  /** 카메라 거리 배율(감시탑 위에서 넓게 본다)과 그 목표. */
  private zoom = 1;
  private zoomTarget = 1;
  /** 조준 중 시야를 내민 정도(21단계, setSight). */
  private sight: { x: number; z: number; zoom: number } | null = null;
  /** 화면 흔들림의 세기(m)와 시계. */
  private shakeAmount = 0;
  /** 고른 흔들림 세기(35단계, 0이면 흔들지 않는다). */
  shakeScale = 1;
  private time = 0;
  /** cover: 밑에 들어서면 흐려지는 지붕(10단계 주유소 캐노피·진료 천막)의 반폭·반깊이. */
  private readonly occluders: { x: number; z: number; hw: number; hd: number; radius: number; top: number; materials: T.MeshStandardMaterial[]; opacity: number; cover?: { hw: number; hd: number } }[] = [];
  /**
   * 바깥 월드(10단계): 건물 안에 있는 동안은 통째로 감춘다(그림자·컬링 계산에서도 빠진다). 땅·건물·나무·소품은
   * 칸(chunks)마다 묶어 초점에서 먼 칸을 감춘다. 안개 배율은 지역(캠핑장 숲·연구시설)에 들어서면 천천히 바뀐다.
   */
  private readonly outdoor = new T.Group();
  private chunks!: Chunks;
  private fogScale = 1;
  private fogTarget = 1;
  /**
   * 건물 안(9단계): 건물마다 처음 들어갈 때 지어 두는 실내 그림, 지금 보이는 것, 바깥 출입문 문짝들, 실내등을 맡는
   * 점광원 셋(늘 장면에 두고 세기만 바꾼다), 실내 카메라의 내려다보는 각도(부드럽게 바뀐다).
   */
  private tx!: BuildingTextures;
  private readonly views = new Map<BuildingId, InteriorView>();
  private view: InteriorView | null = null;
  /** 들어가 있는 건물(실내 그림이 아직 오지 않았어도 카메라·빛은 실내로 맞춘다). */
  private inside: BuildingDef | null = null;
  /**
   * 실내 그림 모듈(10단계). 장면을 만들 때 뒤에서 부르고(loadInterior), 오기 전에 들어간 건물(건물 안에서 이어하기 등)은
   * 오는 대로 짓는다. 불러오지 못하면 다음 부름에서 다시 시도하고, 기다리는 건물이 있으면 2초 뒤 다시 부른다.
   */
  private interiorArt: InteriorArt | null = null;
  private interiorLoad: Promise<void> | null = null;
  private disposed = false;
  private entrances!: ExteriorDoors;
  private readonly roomLights: T.PointLight[] = [];
  private pitch: number = CAMERA.pitch;
  private daylight: Light | null = null;
  /**
   * 품질 단계(13단계, quality.ts). choice는 사용자가 고른 것(auto 포함), level은 지금 쓰는 단계. auto면 처음 단계를
   * 포인터 종류로 정하고, 바깥을 그리는 동안 프레임 시간이 오래 나쁘면 한 단계씩 내린다(autoSteps).
   */
  private choice: QualityChoice = 'auto';
  private level: QualityLevel;
  private profile: QualityProfile;
  private readonly coarse: boolean;
  private readonly autoQ = new AutoQuality();
  private readonly shadowPace = new ShadowPace();
  /** 프레임 시간(성능 표시). render를 부른 간격으로 잰다. */
  readonly meter = new FrameMeter(120);
  private lastFrameAt = 0;
  /** 13단계 월드 꾸밈: 바닥 덮개, 길가 꾸밈, 가로등 가짜 불빛. 그림자를 드리우는 작은 장식(품질 low에서 끈다). */
  private cover!: CoverLayer;
  private roadside!: RoadsideLayer;
  private streetLights!: StreetLights;
  /** 14단계 구역: 밭과 랜드마크. */
  private fields!: FieldLayer;
  private landmarks!: LandmarkLayer;
  private decorCasters!: T.Object3D[];
  private lampNow = 0;
  /** 지난 프레임에 화면에 보인 땅까지의 거리(m). */
  private seen = 40;
  private readonly tint = new T.Color();
  /** 쉘터 창 틈으로 새는 빛. */
  /** build가 읽을 월드 데이터. */
  private readonly world: World;
  private readonly lootables: readonly Lootable[];
  private readonly homeGlow = new T.MeshStandardMaterial({ color: '#0d0b08', emissive: '#ffb765', emissiveIntensity: 0, roughness: 1 });

  /** 29단계: 보급품 투하의 그림. */
  private supply!: SupplyLayer;
  private rescue!: RescueLayer;
  /** 39단계: 던지는 것·불·폭발. */
  private thrown!: ThrowLayer;
  /** 구조 헬기에 탔다(37단계): 생존자를 그리지 않는다. */
  private aboard = false;
  private telegraph!: TelegraphLayer;
  /** 33단계: 비. bolt는 번개 뒤 남은 밝기(0~1). */
  private rain!: RainLayer;
  private rainNow = 0;
  /** 44단계: 땅에 깔린 물안개. */
  private mist!: MistLayer;
  /** 해(밤에는 달)를 보는 방향과, 그림자 지도의 칸에 맞춰 초점을 옮길 때 쓰는 축. */
  private readonly sunDir = new T.Vector3(...INDOOR_SUN);
  private readonly sunSide = new T.Vector3();
  private readonly sunUp = new T.Vector3();
  /** 젖은 바깥(surface.ts wetness). 비가 오면 금방 젖고 그친 뒤 천천히 마른다. 판을 시작할 때는 그때 날씨에 바로 맞춘다(soaked). */
  private soaked = false;
  private bolt = 0;
  /** 이번 프레임에 카메라가 보는 범위(35단계). 이 밖의 칸은 훑지 않는다. */
  private readonly view3d = new T.Frustum();
  private readonly viewProj = new T.Matrix4();
  private readonly leafEye = new T.Vector3();

  constructor(canvas: HTMLCanvasElement, world: World, lootables: readonly Lootable[], options: { quality?: QualityChoice } = {}) {
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    this.coarse = coarse;
    this.choice = options.quality ?? 'auto';
    this.level = this.choice === 'auto' ? autoLevel(coarse) : this.choice;
    this.profile = QUALITY[this.level];
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    // 휴대폰의 높은 화면 배율을 다 쓰면 픽셀 수가 너무 많다. 상한은 품질 단계가 정한다(applyQuality).
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.profile.pixelRatio));
    this.renderer.shadowMap.enabled = true;
    // 셰이더 오류 확인은 개발할 때만: 확인하려면 셰이더마다 다 지어질 때까지 기다려야 해서 화면이 멈칫한다.
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;

    // 흐린 낮: 희뿌연 회녹색 하늘과 안개. 멀수록 흐려져 끝없이 이어진 폐허처럼 보인다.
    this.scene.background = new T.Color(PALETTE.sky);
    this.scene.fog = new T.Fog(PALETTE.sky, 36, 105);
    // 하늘빛을 넉넉히 줘서 그늘에서도 물체 모양이 보이게(그림자가 새까매지지 않게).
    this.scene.add(this.hemi);
    // 반대편에서 오는 약한 보조광(그림자 없음): 해를 등진 면이 평평한 검정이 되지 않게.
    this.scene.add(this.fill);
    this.rig = new LightRig(this.scene);
    this.rig.add(this.lantern);
    // 해와 달: 시각마다 자리를 옮긴다(44단계, daynight.sunDirection). 건물 안에서는 늘 남남서쪽 높이다(INDOOR_SUN).
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(this.profile.shadowMap, this.profile.shadowMap);
    Object.assign(this.sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 104 });
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.035;
    this.scene.add(this.sun, this.sun.target);
    // 그림자를 몇 프레임에 한 번만 그리는 품질에서는 그사이 화면이 움직인 만큼(ShadowPace의 1.5m) 더 넉넉히 남긴다.
    const pad = () => (this.profile.shadowEvery > 1 ? 3 : 0.5);
    trimShadow(this.sun.shadow, this.view3d, this.sunDir, pad);
    for (const s of this.rig.spotShadows) trimShadow(s, this.view3d, null, pad);
    this.world = world;
    this.lootables = lootables;
  }

  /**
   * 월드 그림을 짓는다. 한 번에 다 지으면 화면이 몇 초 통째로 멈추므로(휴대폰은 10초 넘게), 조금 짓고(BUILD_SLICE) 돌려주기를
   * 되풀이한다. 돌려주는 값은 진행(0~1)이고, 부른 쪽이 그사이 화면을 그리고 입력을 받는다. 끝까지 돌리기 전에는 render를 부르지 않는다.
   * 짓는 차례는 차 그림 부르기만 앞으로 옮겼다(뒤의 것이 앞의 것을 쓴다).
   */
  *build(): Generator<number, void> {
    const { world, lootables } = this;
    let mark = performance.now();
    /** 이번 몫의 시간을 다 썼으면 진행 p를 돌려주고 쉰다. */
    const rest = function* (p: number): Generator<number, void> {
      if (performance.now() - mark < BUILD_SLICE) return;
      yield p;
      mark = performance.now();
    };

    this.surface = surfaceAt(world.strips);
    // 차 그림은 따로 묶여 있어 뒤에서 받는다. 먼저 불러 두면 아래에서 셰이더를 지을 때 함께 지어, 온 뒤에 다시 짓지 않는다.
    this.loadCars(0);
    this.addLamps(world);
    // 움직이지 않는 뿌리는 자리를 다시 셈하지 않는다: 뿌리가 바뀌었다고 알리면 그 아래 수천 개가 매 프레임 다시 셈된다.
    this.scene.matrixAutoUpdate = this.outdoor.matrixAutoUpdate = false;
    this.scene.add(this.outdoor);
    this.chunks = new Chunks(this.outdoor);
    // 땅은 동네(둘레 30m 여유까지)만 1m 격자, 바깥은 2m.
    buildGround(this.chunks, world, TOWN_HALF + 30);
    yield* rest(0.05);
    buildPavement(this.outdoor, world.strips);
    buildRoadLines(this.outdoor, world.strips, world.solids);
    yield* rest(0.08);

    const tx = buildingTextures();
    this.tx = tx;
    // 정적 물체는 칸마다 모았다가 칸마다 재질별로 합친다. 보도는 동네를 길게 가로지르므로 따로 한 덩어리.
    const raw = new Map<T.Object3D, T.Group>();
    const rawAt = (s: Solid) => {
      const reach = industrialReach(s);
      const chunk = this.chunks.at(s.x, s.z, reach ?? s.r ?? (s.w ?? 1) / 2, reach ?? s.r ?? (s.d ?? 1) / 2);
      let g = raw.get(chunk);
      if (!g) { g = new T.Group(); raw.set(chunk, g); }
      return g;
    };
    const sidewalks = new T.Group();
    buildSidewalks(sidewalks, world.strips);
    this.outdoor.add(mergeStatic(sidewalks, { tint: true, worn: 'outdoor' }));
    let done = 0;
    for (const s of world.solids) {
      yield* rest(0.1 + 0.15 * (done++ / world.solids.length));
      // 풍차·통신탑(14단계 랜드마크)은 칸 감추기에서 빼고 LandmarkLayer가 따로 짓는다.
      if (s.kind === 'tree' || s.kind === 'pine' || s.kind === 'rock' || s.kind === 'loot' || s.kind === 'windmill' || s.kind === 'radiotower') continue;
      const g = new T.Group();
      g.position.set(s.x, this.surface(s.x, s.z), s.z);
      this.buildSolid(g, s, tx);
      if (occludes(s)) {
        // 가림 건물은 건물마다 따로 합쳐 재질을 복제한다(그 건물만 흐리게).
        const merged = mergeStatic(g, { tint: true, worn: 'outdoor' });
        this.chunks.at(s.x, s.z, s.r ?? (s.w ?? 1) / 2, s.r ?? (s.d ?? 1) / 2).add(merged);
        const seen = this.addOccluder(merged, s);
        // 쉘터 창의 불빛은 따로 그린 판이라, 집이 흐려질 때 함께 흐려지게 맡긴다.
        if (s.kind === 'shelter') { fadable(this.homeGlow); seen.materials.push(this.homeGlow); }
      } else rawAt(s).add(g);
    }
    // 칸 안에서 색만 다른 재질은 하나로 모은다(14단계: 구역 소품이 늘며 칸마다 재질 수만큼 늘던 그리기 호출을 줄인다).
    done = 0;
    for (const [chunk, g] of raw) {
      const merged = mergeStatic(g, { tint: true, worn: 'outdoor' }); merged.matrixAutoUpdate = false; chunk.add(merged);
      yield* rest(0.25 + 0.2 * (++done / raw.size));
    }
    for (const r of world.roofs ?? []) this.addRoof(r, tx);
    yield* rest(0.46);
    // 나무·바닥 자국도 칸마다 나눠 먼 칸·화면 밖 칸을 건너뛴다.
    const place = (x: number, z: number) => this.chunks.at(x, z);
    buildNature(place, world.solids, TOWN_HALF);
    yield* rest(0.48);
    buildContact(place, world.solids, this.surface);
    this.decorCasters = buildDecals(place, world.decals, this.surface);
    yield* rest(0.5);
    // 13단계 월드 꾸밈: 월드 데이터(buildWorld)는 읽기만 하고 따로 시드로 놓는다(dressing.ts). 부딪히지 않는다.
    const avoid = dressingAvoid(world, lootables);
    this.cover = new CoverLayer(this.outdoor, world, coverPlan(world, avoid));
    yield* rest(0.54);
    this.roadside = new RoadsideLayer(this.outdoor, roadsidePlan(world, avoid), this.surface);
    this.streetLights = new StreetLights(this.outdoor, streetLamps(world), this.surface);
    yield* rest(0.57);
    // 14단계 구역: 밭(고랑·작물), 철로(동부 산업 지대), 랜드마크(풍차·통신탑). 크레인·사일로는 정적 물체로 칸에 합친다.
    this.fields = new FieldLayer(this.chunks, DISTRICT_FIELDS, this.surface);
    new TrackLayer(this.chunks, DISTRICT_TRACKS, this.surface);
    this.landmarks = new LandmarkLayer(this.outdoor, world.solids, this.surface);
    yield* rest(0.6);
    this.loot = new LootLayer(this.scene, lootables, tx, this.surface);
    for (const n of this.loot.build(lootables)) yield* rest(0.6 + 0.08 * (n / lootables.length));
    this.lying = new GroundLayer(this.scene, this.surface);
    // 좀비 그림자 거리는 품질 단계가 정한다(mid·low는 24m 밖 좀비의 그림자를 그리지 않는다. 그림자 카메라 범위 밖이라
    // 어차피 거의 그려지지 않는 것을 건너뛴다. 세로 화면 위쪽 끝의 좀비는 그림자 없이 보이다가 24m 안으로 들어오면 생긴다).
    this.zombies = new ZombieLayer(this.scene, this.surface, { shadowRange: this.profile.zombieShadowRange });
    this.fx = new FxLayer(this.scene);
    yield* rest(0.7);
    this.structures = new StructureLayer(this.scene, tx, this.surface);
    this.supply = new SupplyLayer(this.scene, this.surface);
    this.rescue = new RescueLayer(this.scene, this.surface);
    this.thrown = new ThrowLayer(this.scene, this.surface);
    this.telegraph = new TelegraphLayer(this.scene, this.surface);
    this.rain = new RainLayer(this.scene);
    this.mist = new MistLayer(this.scene);
    yield* rest(0.73);
    this.entrances = new ExteriorDoors(this.chunks, tx);
    // 실내 그림은 따로 묶여 있다(10단계). 처음 화면을 보는 사이에 뒤에서 받아 둔다.
    void this.loadInterior().catch(() => undefined);
    for (let i = 0; i < 3; i++) { const l = new T.PointLight('#ffffff', 0, 8, 1.6); this.roomLights.push(l); this.rig.add(l); }

    yield* rest(0.74);
    this.survivor = makeSurvivor();
    this.scene.add(this.survivor.root);
    this.torch = new TorchLight(this.survivor.body);
    this.rig.add(this.fx.flashLight, this.torch.beam, this.thrown.light, this.streetLights.lead);
    this.thrown.hold(this.survivor.fore[0]);
    this.rig.adopt(this.outdoor);
    this.reticle = this.makeReticle();
    this.scene.add(this.reticle);
    this.applyQuality(true);
    // 셰이더는 화면이 뜨기 전에 모두 짓는다(처음 가는 구역, 해 질 녘, 건물에 들어갈 때 멈칫하지 않게).
    // 구성마다, 장면의 덩어리(바깥은 칸)마다 나눠 짓는다. 차 그림이 그사이에 오면 지을 구성이 다시 늘어난다(loadCars).
    this.rig.chill();
    const sets = Math.max(1, this.rig.pending);
    for (let i = 0; this.rig.pending > 0; i++) {
      const parts = this.scene.children.flatMap(c => (c === this.outdoor ? c.children : [c]));
      let n = 0;
      for (const _ of this.rig.warmParts(this.renderer, this.camera, parts)) yield Math.min(0.99, 0.76 + 0.24 * ((i + Math.min(1, ++n / WARM_BATCHES)) / sets));
    }
    // 차 그림이 온 것까지 방금 다 지었다. loadCars가 걸어 둔 다시 짓기는 필요 없다.
    this.warmIn = null;
  }

  /** 지금 품질: 고른 것(auto 포함), 쓰는 단계, auto가 내린 횟수. */
  get quality() { return { choice: this.choice, level: this.level, label: this.profile.label, autoSteps: this.autoQ.steps }; }

  /** 품질을 고른다(설정 창). auto면 포인터 종류로 다시 정하고 다시 잰다. */
  setQualityChoice(choice: QualityChoice) {
    this.choice = choice;
    this.autoQ.steps = 0;
    this.autoQ.reset();
    this.setLevel(choice === 'auto' ? autoLevel(this.coarse) : choice);
  }

  private setLevel(level: QualityLevel) {
    if (level === this.level) return;
    this.level = level;
    this.profile = QUALITY[level];
    this.applyQuality(false);
  }

  /** 품질 단계를 그리기에 넣는다. 첫 번째(first)는 생성자에서 이미 맞춘 픽셀 비율·그림자 지도를 건드리지 않는다. */
  private applyQuality(first: boolean) {
    const p = this.profile;
    if (!first) {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, p.pixelRatio));
      if (this.width && this.height) this.renderer.setSize(this.width, this.height, false);
      if (this.sun.shadow.mapSize.x !== p.shadowMap) {
        // 그림자 지도는 다음 그리기에서 새 크기로 다시 만든다.
        this.sun.shadow.mapSize.set(p.shadowMap, p.shadowMap);
        this.sun.shadow.map?.dispose();
        this.sun.shadow.map = null;
      }
    }
    const spot = this.rig.setSpotShadow(p.light.torchShadow), street = this.rig.setStreet(p.light.street);
    if ((spot || street) && !first) { this.rig.chill(); this.warmIn = 0.3; }
    // 갱신을 거르는 단계에서는 render가 needsUpdate로 때를 정한다.
    this.renderer.shadowMap.autoUpdate = p.shadowEvery <= 1;
    this.shadowPace.reset();
    // 거르는 동안 움직이는 몸이 지도에 있으면 그림자가 몸보다 늦게 따라와 흔들린다: 발밑의 둥근 그림자만 남긴다(좀비는 zombieShadowRange 0).
    castShadows(this.survivor.root, p.shadowEvery <= 1);
    this.zombies.setShadowRange(p.zombieShadowRange);
    for (const m of this.decorCasters) m.castShadow = p.decorShadows;
    this.roadside.setShadows(p.decorShadows);
    this.cover.setShare(p.cover.share, p.cover.shrubs);
    surfaceDetail.value = p.surface;
    this.fields.setShare(p.district.crops);
    this.landmarks.setSpin(p.district.spin);
    this.cover.chunks.invalidate();
    this.roadside.chunks.invalidate();
  }

  /**
   * 성능 표시용(13단계 ?perf): 지난 프레임의 그리기 호출·삼각형(그림자 그리기 포함, three.js가 센 값), 프레임 시간,
   * 보이는 칸, 그리는 덮개 수, 켜 둔 가로등 수, 품질.
   */
  perfStats() {
    const info = this.renderer.info.render;
    return {
      calls: info.calls, triangles: info.triangles, frame: this.meter.summary(), pixelRatio: this.renderer.getPixelRatio(),
      chunks: this.chunks.stats(), cover: this.cover.stats(), roadside: this.roadside.stats(), lamps: this.streetLights.stats(), quality: this.quality,
      crops: this.fields.stats(), landmarks: this.landmarks.stats(),
    };
  }

  private buildSolid(g: T.Group, s: Solid, tx: ReturnType<typeof buildingTextures>) {
    switch (s.kind) {
      case 'house': case 'shelter': house(g, tx, s, s.kind === 'shelter', enterable(s)); break;
      // 10단계 지역 건물과 소품(art/regionArt.ts)
      case 'garage': case 'lodge': case 'market': case 'police': case 'hospital': case 'barracks': case 'lab': case 'autoshop': regionBuilding(g, tx, s); break;
      case 'pump': pump(g, tx, s); break;
      case 'tank': tank(g, s); break;
      case 'sign': signpost(g, tx, s); break;
      case 'truck': truck(g, tx, s); break;
      case 'booth': booth(g, tx, s); break;
      case 'container': container(g, tx, s); break;
      case 'generator': generator(g, s); break;
      case 'dish': dish(g, s); break;
      case 'tent': tent(g, s); break;
      case 'picnic': picnic(g, tx, s); break;
      case 'shed': shed(g, tx, s); break;
      case 'store': store(g, tx, s, enterable(s)); break;
      case 'shop': shop(g, tx, s); break;
      case 'warehouse': warehouse(g, tx, s); break;
      case 'office': office(g, tx, s); break;
      case 'tower': tower(g, s); break;
      case 'car': case 'van': case 'bus': vehicle(g, s); break;
      case 'barrier': barrier(g, tx, s); break;
      case 'fence': if (s.variant === 3) chainFence(g, s); else fence(g, tx, s); break;
      case 'wall': wall(g, tx, s); break;
      case 'dumpster': dumpster(g, s); break;
      case 'crate': crate(g, tx, s); break;
      case 'sandbag': sandbags(g, s); break;
      case 'barrel': barrel(g, s); break;
      case 'pole': if (s.variant === 1) canopyPost(g, s); else pole(g, s); break;
      case 'log': log(g, s); break;
      case 'pallet': pallet(g, tx, s); break;
      case 'rubble': rubble(g, s); break;
      case 'bin': bin(g, s); break;
      case 'woodpile': woodpile(g, s); break;
      case 'bed': cot(g, s); break;
      case 'barn': case 'hay': case 'scarecrow': districtProp(g, tx, s); break;
      case 'depot': case 'crane': case 'silo': case 'forklift': case 'boxcar': case 'overpass': industrialProp(g, tx, s); break;
      case 'church': case 'steeple': case 'grave': woodlandProp(g, tx, s); break;
      case 'ruin': case 'school': case 'busstop': case 'playset': case 'bodybags': case 'radioset': suburbProp(g, tx, s); break;
      case 'heli': case 'helitail': heliProp(g, s); break;
      case 'tree': case 'pine': case 'rock': case 'loot': case 'windmill': case 'radiotower': break;
    }
  }

  /**
   * 높은 건물이 카메라와 플레이어 사이에 서면 반투명하게 만든다. 이 건물만 재질을 따로 복제해
   * 다른 건물은 그대로 둔다. 높이(지붕·탱크 포함)로 화면에서 가리는 범위를 잡는다.
   */
  private addOccluder(g: T.Object3D, s: Solid) {
    const clones = new Map<T.Material, T.MeshStandardMaterial>();
    g.traverse(o => {
      if (!(o instanceof T.Mesh)) return;
      const base = o.material as T.MeshStandardMaterial;
      let c = clones.get(base);
      // 복제는 셰이더에 덧붙인 것(낡은 자국)을 옮겨 오지 않으므로 다시 입힌다.
      if (!c) { c = base.clone(); if (base.vertexColors) weathered(c); fadable(c); clones.set(base, c); }
      o.material = c;
    });
    const top = s.kind === 'tower' ? (s.h ?? 10) : (s.h ?? 3) * 1.6;
    this.occluders.push({ x: s.x, z: s.z, hw: s.r ?? (s.w ?? 1) / 2, hd: s.r ?? (s.d ?? 1) / 2, radius: s.r ?? Math.max(s.w ?? 1, s.d ?? 1) / 2, top, materials: [...clones.values()], opacity: 1 });
    return this.occluders[this.occluders.length - 1];
  }

  /** 부딪히지 않는 지붕(10단계): 그 칸에 넣고, 뒤에 가거나 밑에 들어서면 흐려지게 한다. */
  private addRoof(r: Roof, tx: BuildingTextures) {
    const merged = mergeStatic(roofMesh(tx, r), { tint: true, worn: 'outdoor' });
    this.chunks.at(r.x, r.z, r.w / 2, r.d / 2).add(merged);
    const o = this.addOccluder(merged, { kind: 'shed', x: r.x, z: r.z, w: r.w, d: r.d, h: r.h });
    o.top = r.h + 1;
    o.cover = { hw: r.w / 2 + 0.3, hd: r.d / 2 + 0.3 };
  }

  /** 지역 안개 배율(10단계, 1 = 평소). 캠핑장 숲·연구시설처럼 시야가 좁은 곳은 1보다 작다. 천천히 바뀐다. */
  setFogScale(k: number) { this.fogTarget = k; }
  /** 빗줄기의 굵기(33단계, 0~1). 빛과 안개는 setDaylight에 날씨를 입힌 값을 준다. */
  setRain(k: number) { this.rainNow = k; }
  /** 번개: 하늘이 한 번 밝아졌다 스르르 꺼진다(깜빡이지 않는다). */
  flash() { this.bolt = 1; }

  /** 시험·확인용: 바깥 칸 수와 지금 보이는 칸 수, 바깥이 보이는가. */
  renderStats() { return { ...this.chunks.stats(), outdoor: this.outdoor.visible, fog: Math.round(this.fogScale * 100) / 100 }; }

  /** 플레이어가 건물 뒤(카메라 반대쪽)에서 그 건물이 화면에 드리우는 범위 안에 있으면 흐리게. */
  private fadeOccluders(px: number, pz: number, dt: number) {
    // 카메라에서 플레이어 쪽(바닥 위 방향)
    const fx = -Math.sin(CAMERA.yaw), fz = -Math.cos(CAMERA.yaw);
    const reach = 1 / Math.tan(CAMERA.pitch);
    for (const o of this.occluders) {
      const dx = px - o.x, dz = pz - o.z;
      const along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
      // along > 0: 건물 가운데보다 카메라에서 먼 쪽에 있을 때만. 앞(카메라 쪽) 벽을 따라 걸을 때는 흐리지 않는다.
      // 카메라 쪽 벽면(남·동) 바깥에 있으면 건물이 가릴 수 없다. radius는 긴 건물(학교)의 앞마당까지 덮으므로 따로 거른다.
      const front = dx * Math.sign(-fx) > o.hw || dz * Math.sign(-fz) > o.hd;
      const behind = (!front && along > 0 && along < o.radius + o.top * reach + 0.6 && side < o.radius + 0.9)
        || (!!o.cover && Math.abs(dx) < o.cover.hw && Math.abs(dz) < o.cover.hd);
      const want = behind ? (o.cover ? 0.16 : 0.28) : 1;
      if (Math.abs(want - o.opacity) < 1e-3) continue;
      o.opacity += (want - o.opacity) * Math.min(1, dt * 8);
      if (Math.abs(want - o.opacity) < 0.01) o.opacity = want;
      for (const m of o.materials) { m.opacity = o.opacity; m.transparent = !(m.depthWrite = o.opacity > 0.99); }
    }
  }

  /**
   * 쉘터 등불(7단계): 집 남쪽 문 옆과 동쪽 벽(침대 위)에 단 갓등. 저녁부터 켜져 마당을 따뜻하게 비춘다.
   * 쉘터 집이 없는 월드(시험용)면 달지 않는다.
   */
  private addLamps(world: World) {
    this.rig.addFixed(this.workLamp);
    const house = world.solids.find(s => s.kind === 'shelter');
    if (!house) return;
    const hw = (house.w ?? 0) / 2, hd = (house.d ?? 0) / 2;
    const spots = [{ x: house.x + 1.6, z: house.z + hd + 0.18, y: 2.35 }, { x: house.x + hw + 0.18, z: BED.z - 0.2, y: 2.25 }];
    const panes = new T.Mesh(shelterPanes(house.w ?? 0, house.d ?? 0), this.homeGlow);
    panes.position.set(house.x, this.surface(house.x, house.z), house.z);
    this.outdoor.add(panes);
    const metal = new T.MeshStandardMaterial({ color: '#3b3c37', roughness: 0.6, metalness: 0.4, flatShading: true });
    for (const sp of spots) {
      const glow = new T.MeshStandardMaterial({ color: '#d8c29a', emissive: '#ffcf86', emissiveIntensity: 0, roughness: 0.4 });
      const y = this.surface(sp.x, sp.z) + sp.y;
      const shade = new T.Mesh(new T.ConeGeometry(0.2, 0.16, 8, 1, true), metal);
      shade.position.set(sp.x, y + 0.08, sp.z);
      const bulb = new T.Mesh(new T.SphereGeometry(0.075, 8, 6), glow);
      bulb.position.set(sp.x, y, sp.z);
      const arm = new T.Mesh(new T.BoxGeometry(0.04, 0.04, 0.3), metal);
      arm.position.set(sp.x, y + 0.16, sp.z);
      this.scene.add(shade, bulb, arm);
      const light = new T.PointLight('#ffc77a', 0, LAMP_REACH, 1.3);
      light.position.set(sp.x, y - 0.1, sp.z);
      this.rig.addFixed(light);
      this.lamps.push({ light, glow });
    }
  }

  /**
   * 쉘터의 전기(18단계): 돌고 있는 발전기의 자리(없으면 null). 쉘터 등불이 세지고 멀리 닿으며, 발전기에 단 작업등이 켜진다.
   * 등불은 저녁부터만 켜지므로 낮에는 달라지는 것이 없다.
   */
  setPower(gen: { x: number; z: number } | null) {
    if (gen) this.workLamp.position.set(gen.x, this.surface(gen.x, gen.z) + 2.6, gen.z);
    if (!!gen === this.powered) return;
    this.powered = !!gen;
    for (const m of this.lamps) m.light.distance = gen ? FACILITY.generator.lampReach : LAMP_REACH;
    // 다음 setDaylight가 세기를 다시 넣는다.
    this.lampLevel = -1;
  }

  /**
   * 그 시각의 빛을 넣는다(7단계, daynight.lightAt). 해(밤에는 달)·하늘빛·보조광, 하늘과 안개(밤에는 가까이 와 멀리가
   * 흐려진다), 손전등과 쉘터 등불의 세기. 매 프레임 불러도 싸다(값만 바꾼다).
   */
  setDaylight(l: Light) {
    this.daylight = l;
    // 건물 안은 손전등으로 살피는 곳이라 좀비를 따로 밝히지 않는다.
    this.zombies.setLift(this.inside ? 0 : zombieLift(l.dark, this.haze), this.inside ? 0 : overcast(l.dark, this.haze));
    if (this.inside) { this.indoorLight(l, this.inside); return; }
    // 번개는 하늘빛과 함께 해 자리의 빛도 밝혀, 번쩍이는 순간 그림자가 선다.
    this.sun.intensity = l.sun + this.bolt * 2.2; this.sun.color.setHex(l.sunColor);
    this.sunDir.set(l.dir.x, l.dir.y, l.dir.z);
    // 흐린 날은 그림자가 옅고 가장자리가 넓게 번진다.
    this.sun.shadow.intensity = Math.max(l.shade, this.bolt * 0.8); this.sun.shadow.radius = 1 + 3 * (1 - l.shade / 0.95);
    this.hemi.intensity = l.hemi + this.bolt * 1.5; this.hemi.color.setHex(l.hemiSky); this.hemi.groundColor.setHex(l.hemiGround);
    this.fill.intensity = l.fill;
    (this.scene.background as T.Color).setHex(l.sky);
    const fog = this.scene.fog as T.Fog;
    fog.color.setHex(l.sky); fog.near = l.fogNear * this.fogScale; fog.far = l.fogFar * this.fogScale;
    this.lantern.intensity = eyeGlow(l.lamp, l.dark, null);
    this.lampNow = l.lamp;
    if (Math.abs(l.lamp - this.lampLevel) > 0.005) {
      this.lampLevel = l.lamp;
      const k = this.powered ? FACILITY.generator.lampMul : 1;
      for (const m of this.lamps) { m.light.intensity = l.lamp * 7 * k; m.glow.emissiveIntensity = l.lamp * 2.4 * k; }
      // 판자로 막은 창 틈으로 새는 빛(44단계): 전기가 들어오면 환하고, 없으면 등잔불만큼만 비친다.
      this.homeGlow.emissiveIntensity = l.lamp * (this.powered ? 1.5 : 0.16);
      this.workLamp.intensity = this.powered ? l.lamp * 11 : 0;
    }
  }

  /**
   * 건물 안의 빛(9단계): 바깥 하늘·안개 대신 어둠, 해는 창으로 드는 정도로 약하게(그림자는 남긴다), 하늘빛도
   * 건물 분위기(mood.dark)만큼 줄인다. 44단계: 낮에는 창빛과 하늘빛이 방을 밝히고 등은 약하며, 밤에는 푸른 어둠 속에 등 둘레만 밝다.
   * 몸 둘레의 약한 빛은 낮에도 둔다(어두운 건물일수록 약하다: 손전등이 필요하다). 밤이면 더 어둡다.
   */
  private indoorLight(l: Light, def: BuildingDef) {
    const day = 1 - l.dark, dim = 1 - def.mood.dark * 0.55, own = def.mood.day;
    this.sunDir.set(...INDOOR_SUN);
    this.sun.shadow.intensity = 0.95; this.sun.shadow.radius = 1.5;
    this.sun.intensity = (0.1 + (own ? 0.5 : 0.9) * day) * dim; this.sun.color.set(def.mood.window).lerp(this.tint.setHex(l.sunColor), 0.45);
    this.hemi.intensity = (0.27 + 0.8 * day) * dim * (1 - 0.35 * murk(def.mood.dark)); this.hemi.color.set(def.mood.window).lerp(this.tint.setHex(0x7f97c8), 0.75 * l.dark); this.hemi.groundColor.setHex(0x1d1e1b);
    this.fill.intensity = 0.08;
    // 창에서 드는 빛(44단계 보완, indoorDaylight.ts): 낮에는 햇빛, 밤에는 푸른 달빛. 세기와 안쪽의 어둡기는 건물마다 다르고,
    // 비와 안개에는 바깥의 해와 달만큼 약해진다. 성격을 정하지 않은 건물(쉘터 등)은 예전 빛 그대로다.
    if (own) {
      indoorDay.shade.value.set(own.deep + (0.34 - own.deep) * l.dark, 1.25 - 0.6 * l.dark);
      indoorDay.sun.value.set(own.sun ?? def.mood.window).lerp(this.tint.setHex(l.sunColor), 0.35).multiplyScalar(own.beam * day * l.open).add(this.tint.setHex(0x5d82d6).multiplyScalar(0.17 * own.moon * l.dark * l.open));
    } else { indoorDay.shade.value.set(1, 1); indoorDay.sun.value.setHex(0x000000); }
    (this.scene.background as T.Color).setHex(0x060708);
    const fog = this.scene.fog as T.Fog;
    fog.color.setHex(0x060708); fog.near = 60; fog.far = 200;
    this.lantern.intensity = eyeGlow(l.lamp, l.dark, def.mood.dark);
  }

  /**
   * 건물에 들어가거나(def) 나온다(null). 그 건물 실내를 처음이면 짓고 보인다. 카메라는 다음 프레임에 바로 그 자리로
   * 옮긴다(화면이 어두운 사이에 바뀐다).
   */
  setInterior(def: BuildingDef | null) {
    this.view?.setVisible(false);
    this.view = null;
    this.inside = def;
    // 건물 안에서는 바깥을 통째로 감춘다(보이지도 않는데 그림자·컬링 계산만 든다).
    this.outdoor.visible = !def;
    this.cars?.setVisible(!def);
    this.chunks.invalidate();
    if (def) {
      // 실내 그림이 아직 오지 않았으면 오는 대로 짓는다(loadInterior). 그동안 바닥판 없이 어두운 실내다.
      if (this.interiorArt) this.showInterior(def);
      else void this.loadInterior().catch(() => undefined);
      const lamp = new T.Color(def.mood.lamp);
      for (const l of this.roomLights) l.color.copy(lamp);
    }
    for (const l of this.roomLights) l.intensity = 0;
    this.pitch = def ? INDOOR.pitch : CAMERA.pitch;
    this.zoom = this.zoomTarget = def ? INDOOR.zoom : 1;
    this.placed = false;
    this.snapView = true;
    if (this.daylight) this.setDaylight(this.daylight);
  }
  private snapView = false;
  private readonly doorOpen = new Map<string, boolean>();

  /** 실내 그림이 왔는가(드나들기가 이것을 기다려 어두운 화면에서 자리를 옮긴다). */
  get interiorReady() { return this.interiorArt !== null; }

  /**
   * 실내 그림 모듈을 불러 둔다(10단계). 여러 번 불러도 한 번만 받는다. 실패하면 2초 동안은 그 실패를 그대로 돌려주고
   * (매 프레임 다시 받지 않게), 그 뒤의 부름에서 다시 받는다. 들어가 있는 건물이 그림을 기다리면 2초 뒤 스스로 다시 받는다.
   */
  loadInterior(): Promise<void> {
    if (this.interiorLoad) return this.interiorLoad;
    const load: Promise<void> = import('./art/interiorView').then(m => {
      this.interiorArt = m;
      if (!this.disposed && this.inside && !this.view) this.showInterior(this.inside);
    }, (e: unknown) => {
      setTimeout(() => {
        if (this.interiorLoad === load) this.interiorLoad = null;
        if (!this.disposed && this.inside && !this.interiorArt) void this.loadInterior().catch(() => undefined);
      }, 2000);
      throw e;
    });
    this.interiorLoad = load;
    return load;
  }

  /** 그 건물 실내 그림을 (처음이면 짓고) 보인다. */
  private showInterior(def: BuildingDef) {
    const art = this.interiorArt!;
    let v = this.views.get(def.id);
    if (!v) { v = new art.InteriorView(this.scene, def, this.tx); this.views.set(def.id, v); }
    v.setVisible(true);
    this.view = v;
    this.snapView = true;
  }

  /** 문 상태를 그림에 맞춘다(바깥 출입문과 들어가 있는 건물의 문). 매 프레임 불러도 싸다. */
  syncDoors(indoors: Indoors) {
    const a = indoors.active;
    if (a) for (const d of a.doors.values()) this.doorOpen.set(d.def.id, d.state === 'open' || d.state === 'broken');
    for (const it of indoors.list.values()) {
      this.entrances.set(it.def.id, it.entrance.state);
      const v = this.views.get(it.def.id);
      if (v) for (const d of it.doors.values()) v.setDoor(d.def.id, d.state);
      for (const w of it.windows.values()) { this.entrances.setWindow(w.def.id, w.state === 'broken'); v?.setWindow(w.def.id, w.state === 'broken'); }
    }
  }

  /** 들어가 있는 건물 그림의 상태(시험용). */
  interiorDebug() { return this.view ? { id: this.view.def.id, cut: this.view.cutCount(), covers: this.view.coverState(), lights: this.roomLights.map(l => Math.round(l.intensity * 10) / 10) } : null; }

  /** 실내등: 플레이어에게 가까운 등 셋에 점광원을 옮긴다. 고장 난 등은 깜빡이고, 비상등은 붉고 약하다. */
  private placeRoomLights(px: number, pz: number) {
    const v = this.view!;
    const lamps: { x: number; z: number; kind: string; broken?: boolean; d: number }[] = [];
    for (const r of v.def.rooms) for (const l of r.lamps ?? []) {
      const x = v.def.ox + l.x, z = v.def.oz + l.z;
      lamps.push({ x, z, kind: l.kind, broken: l.broken, d: Math.hypot(x - px, z - pz) });
    }
    lamps.sort((a, b) => a.d - b.d);
    const dark = this.daylight?.dark ?? 0;
    this.roomLights.forEach((light, i) => {
      const l = lamps[i];
      if (!l) { light.intensity = 0; return; }
      light.position.set(l.x, 2.3, l.z);
      const flicker = l.broken ? (Math.sin(this.time * 23 + i * 7) > 0.35 && Math.sin(this.time * 3.1 + i) > -0.6 ? 0.85 : 0.08) : 1;
      if (l.kind === 'emergency') { light.color.setHex(0xff4a32); light.intensity = 3.2 * flicker; light.distance = 6; }
      else { light.color.set(v.def.mood.lamp); light.intensity = (l.kind === 'tube' ? 5.5 : 4.6) * (v.def.mood.day ? 0.2 + dark * 0.56 : 0.4 + dark * 0.75) * flicker; light.distance = 8; }
      // 쉘터 안(44단계): 발전기가 멎었으면 천장등 대신 등잔불만 있다. 어둡고 붉고 조금씩 흔들린다.
      if (v.def.home && !this.powered) { light.color.setHex(0xff9a4a); light.intensity *= 0.62 + 0.05 * Math.sin(this.time * 5.3 + i * 2) + 0.03 * Math.sin(this.time * 11.7 + i); }
    });
  }

  /** 마우스 조준점 표시: 바닥에 눕힌 고리와 가운데 점. */
  private makeReticle() {
    const g = new T.Group();
    const m = new T.MeshBasicMaterial({ color: PALETTE.accent, transparent: true, opacity: 0.85, depthWrite: false });
    const ring = new T.Mesh(new T.RingGeometry(0.42, 0.5, 28), m);
    const dot = new T.Mesh(new T.CircleGeometry(0.07, 10), m);
    for (const part of [ring, dot]) { part.rotation.x = -Math.PI / 2; part.position.y = 0.06; g.add(part); }
    g.visible = false;
    return g;
  }

  /** 뒤질 곳의 상태(닫힘·열림·비움)와, 지금 손이 닿는 곳(바닥 고리). */
  setLoot(id: string, status: LootStatus) { this.loot.setStatus(id, status); }
  setLootFocus(id: string | null) { this.loot.setFocus(id); this.lying.setFocus(id); this.supply.setFocus(!!id?.startsWith('supply-')); }
  /** 보급품 투하(29단계): 비행기 그림자·낙하산·상자·연기. */
  setSupply(now: SupplyNow | null, opened: boolean, dir: number) { this.supply.update(this.inside ? null : now, opened, dir, this.time); }
  /** 구조 신호(37단계): 초록 연막과 헬기. aboard면 생존자는 헬기 안이다. */
  setRescue(v: RescueView, aboard: boolean) { this.aboard = aboard; this.rescue.update(this.inside ? { heli: null, gone: 0, smoke: false, focus: false } : v, this.time); }
  /** 바닥에 놓인 것(27단계)을 판과 맞춘다. 바뀐 것이 없으면 아무것도 하지 않는다. */
  syncGround(l: Lying) { this.lying.sync(l, this.focus.x, this.focus.z); }
  /**
   * 새 탐험·이어하기: 떨어진 것·핏자국·효과를 치운다. 카메라는 다음 프레임에 플레이어 자리로 바로
   * 옮긴다(이어할 때 먼 곳에서 미끄러져 오지 않게).
   */
  resetRun() { this.setInterior(null); this.thrown.clear(); this.lying.clear(); this.fx.clear(); this.zombies.clear(); this.structures.clear(); this.cars?.clear(); this.shakeAmount = 0; this.soaked = false; this.placed = false; this.sight = null; this.zoom = this.zoomTarget = this.speedZoom = 1; }

  /** 차 목록(11단계). 판이 바뀔 때(새 탐험·이어하기) 새 목록을 준다. */
  setVehicles(list: readonly Vehicle[]) { this.carList = list; }
  /** 타고 있는 차(null이면 걸어 다닌다). */
  setDriving(v: Vehicle | null) { this.driving = v; }
  /** 차가 부딪혔다: 부딪힌 자리에 불티와 고리, 세기만큼 흔들림. dir은 차가 가던 방향. */
  crashFx(x: number, z: number, dir: number, impact: number) {
    const y = this.surface(x, z) + 0.7;
    this.fx.ricochet(x, y, z, dir + Math.PI, Math.min(14, 3 + Math.round(impact)));
    if (impact > 6) this.fx.impact(x, y, z);
  }
  /** 시험용: 그린 차 수와 보이는 차 수. */
  vehicleStats() { return this.cars?.stats() ?? { built: 0, shown: 0 }; }

  /** 차 그림 모듈을 받는다. 실패하면 조금 기다렸다 다시(최대 5번). */
  private loadCars(tries: number) {
    import('./art/vehicleArt').then(m => {
      if (this.disposed || this.cars) return;
      this.cars = new m.VehicleLayer(this.scene, this.surface);
      this.cars.setVisible(!this.inside);
      this.rig.add(this.cars.beam);
      this.rig.chill();
      this.warmIn = 1;
    }, () => { if (!this.disposed && tries < 4) setTimeout(() => this.loadCars(tries + 1), 2000 * (tries + 1)); });
  }

  /** 쉘터 구조물(6단계): 목록이 바뀌었을 때(version)만 다시 맞춘다. */
  syncStructures(list: readonly Structure[], version: number, now: number) { this.structures.sync(list, version, now); }
  /** 짓기 미리보기(null이면 감춘다)와 쉘터 구역 점선. */
  setGhost(g: { kind: StructureKind; x: number; z: number; rot: number; ok: boolean } | null) { this.structures.setGhost(g); }
  showBuildArea(on: boolean) { this.structures.showArea(on); }
  /** 손 닿는 구조물(수리·열기·오르기)이나 철거할 구조물의 바닥 테두리. */
  setStructureFocus(id: string | null, danger = false) { this.structures.setFocus(id, danger); }
  /** 구조물이 맞았다: 나뭇조각이 튀고 막대가 잠깐 뜬다. 부서졌으면 사방으로 많이. */
  structureHitFx(id: string, x: number, z: number, dir: number, destroyed: boolean) {
    this.structures.flash(id);
    this.fx.splinters(x, this.surface(x, z) + 0.9, z, destroyed ? null : dir, destroyed ? 26 : 7);
  }
  /** 자동 포탑(40단계): 총이 보는 쪽, 쏜 순간의 불꽃·탄피·탄도. 감전: 푸른 불티. */
  setTurret(id: string, view: TurretView) { this.structures.setTurret(id, view, this.daylight?.dark ?? 0); }
  turretFx(x: number, z: number, dir: number, len: number) {
    const sx = Math.sin(dir), sz = Math.cos(dir), y = this.surface(x, z) + 1.12;
    this.fx.muzzle(x + sx * 0.95, y, z + sz * 0.95, dir, 0.75);
    this.fx.eject(x + sx * 0.1, y, z + sz * 0.1, dir, false);
    if (len > 1.1) this.fx.tracerFx(x + sx * 0.95, y, z + sz * 0.95, dir, len - 0.95);
  }
  shockFx(x: number, z: number, dir: number) { this.fx.ricochet(x, this.surface(x, z) + 1.1, z, dir, 9); }
  /** 지었다·고쳤다: 발밑에서 나뭇조각이 조금 튄다. */
  buildFx(x: number, z: number) { this.fx.splinters(x, this.surface(x, z) + 0.3, z, null, 10); }
  /** 카메라 거리 배율(1 = 평소). 감시탑 위에서 넓게 보거나 건설할 때 조금 물러선다. */
  setZoom(k: number) { this.zoomTarget = k; }
  /** 조준(21단계): 카메라가 볼 곳(플레이어에서 떨어진 거리, m)과 거리 배율. 조준하지 않으면 null. */
  setSight(s: { x: number; z: number; zoom: number } | null) { this.sight = s; }
  /**
   * 화면의 한 점이 카메라가 보는 곳에서 바닥으로 얼마나 떨어졌는가(m). 카메라가 옮겨 가도 값이 같아서, 조준할 때 포인터가
   * 가운데에서 먼 만큼 시야를 내미는 데 쓴다(조준점에서 재면 시야가 나갈수록 조준점도 나가 끝없이 밀린다).
   */
  offsetAt(px: number, py: number): { x: number; z: number } | null {
    const at = this.pick(px, py);
    return at && { x: at.x - this.focus.x, z: at.z - this.focus.z };
  }

  /** 맞은 자리의 피와 고리. dir은 맞은 쪽(때린 쪽 반대) 방향. */
  hitFx(x: number, z: number, dir: number, heavy = false) {
    const y = this.surface(x, z) + 1.25;
    this.fx.blood(x, y, z, dir, heavy ? 16 : 9);
    this.fx.impact(x - Math.sin(dir) * 0.25, y, z - Math.cos(dir) * 0.25);
  }
  /** 던지는 것(39단계): 날아가는 것과 불, 겨누는 자리(null이면 감춘다), 손에 든 것. */
  setThrows(t: Throws) { this.thrown.track = t; }
  setThrowAim(a: ThrowAim | null) { this.thrown.setAim(a); }
  clearThrows() { this.thrown.clear(); }
  /** 터졌다: 번쩍임, 연기, 튀는 흙과 불티. */
  explodeFx(x: number, z: number) {
    const y = this.surface(x, z) + 0.2;
    this.thrown.explode(x, y, z);
    this.fx.splinters(x, y, z, null, 22);
    for (let i = 0; i < 5; i++) this.fx.ricochet(x, y + 0.3, z, (i / 5) * Math.PI * 2, 4);
  }
  /** 병이 깨졌다. */
  shatterFx(x: number, z: number) { this.fx.ricochet(x, this.surface(x, z) + 0.15, z, 0, 5); }
  /** 우두머리의 예고(36단계): 곧 덮칠 자리를 바닥에 붉게 그린다. */
  setTelegraph(t: Telegraph | null) { this.telegraph.update(this.inside ? null : t); }
  /** 우두머리가 땅을 내려찍었다: 둘레로 흙과 부스러기가 튄다. */
  slamFx(x: number, z: number) {
    const y = this.surface(x, z) + 0.15;
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; this.fx.splinters(x + Math.sin(a) * 1.4, y, z + Math.cos(a) * 1.4, a, 4); }
  }
  /** 쓰러진 자리의 핏자국(key = 좀비 id, 치울 때 함께 지운다). */
  corpseFx(x: number, z: number, key: number) { this.fx.bloodPool(x, this.surface(x, z), z, key); }
  clearCorpse(key: number) { this.fx.clearPool(key); }
  /** 장비가 바뀌었을 때 생존자의 겉모습(든 무기, 겉옷). */
  /** 손전등(15단계): 지니고 있는가, 빛의 세기(0 = 꺼짐), 건물 안에서 앞쪽 벽까지의 거리(바깥은 null). */
  setTorch(carried: boolean, power: number, reach: number | null) { this.torch.set(carried, power, reach); }
  /** 확인용: 손전등 빛의 세기와 지금까지 지은 셰이더 수(켜고 꺼도 늘지 않아야 한다). */
  lightDebug() { return { set: this.rig.current, points: this.rig.levels(), programs: this.renderer.info.programs?.length ?? 0 }; }
  torchDebug() { return { beam: Math.round(this.torch.intensity * 10) / 10, glow: Math.round(this.lantern.intensity * 10) / 10, programs: this.renderer.info.programs?.length ?? 0 }; }

  dress(eq: Equipment) { dressSurvivor(this.survivor, (eq.weapon ?? 'fists') as HeldId | 'fists', { armor: eq.armor, head: eq.head, pack: eq.pack, optic: eq.wear.optic, muzzle: eq.wear.muzzle, magazine: eq.wear.magazine, grip: eq.wear.grip }); }
  /** 근접 무기가 지나간 자국(width: 야구방망이는 넓게, 식칼은 좁게). */
  swingFx(x: number, z: number, dir: number, reach: number, width = 1) { this.fx.swing(x, this.surface(x, z) + 0.95, z, dir, reach, width); }
  /**
   * 총을 쐈다(8단계): 총구 불꽃, 탄피, 알마다 탄도. 꿰뚫지 못하고 벽에 닿은 알은 그 자리에 불티가 튄다.
   * perch는 감시탑 위 높이(총구도 그만큼 높다). quiet: 소음기를 달아 불꽃이 작다(30단계).
   */
  shotFx(px: number, pz: number, perch: number, gun: GunId, traces: readonly ShotTrace[], dir: number, quiet = false) {
    const mz = quiet ? { ...MUZZLE[gun], ahead: MUZZLE[gun].ahead + SUPPRESSOR_LENGTH } : MUZZLE[gun], fx = Math.sin(dir), fz = Math.cos(dir), rx = Math.cos(dir), rz = -Math.sin(dir);
    const base = this.surface(px, pz) + perch;
    const x = px + fx * mz.ahead - rx * mz.side, z = pz + fz * mz.ahead - rz * mz.side, y = base + mz.height;
    this.fx.muzzle(x, y, z, dir, FLASH[gun] * (quiet ? 0.3 : 1));
    // 산탄총은 펌프를 당길 때 탄피가 나오지만, 쏜 순간에 함께 튕겨 손맛을 맞춘다.
    this.fx.eject(px + fx * 0.45 - rx * 0.05, y - 0.05, pz + fz * 0.45 - rz * 0.05, dir, gun === 'shotgun');
    for (const t of traces) {
      // 탄도는 총구에서 시작한다(판정은 몸 가운데에서, 그림은 총구에서. 둘의 차이는 1m 남짓이라 보이지 않는다).
      const len = Math.max(0.2, t.len - mz.ahead);
      this.fx.tracerFx(x, y - 0.05, z, t.dir, len);
      // 벽에 막힌 알은 그 자리에 불티가 튄다. 사거리 끝까지 날아간 알은 그냥 사라진다.
      if (t.wall && !t.hit && t.len > mz.ahead + 0.3) {
        const ex = px + Math.sin(t.dir) * t.len, ez = pz + Math.cos(t.dir) * t.len;
        this.fx.ricochet(ex, this.surface(ex, ez) + 0.9 + perch * 0.3, ez, t.dir, gun === 'shotgun' ? 2 : 5);
      }
    }
  }
  /** 총구 앞(쏘는 순간의 소리·흔들림 기준점). */
  muzzleAt(px: number, pz: number, dir: number, gun: GunId) {
    const mz = MUZZLE[gun];
    return { x: px + Math.sin(dir) * mz.ahead, z: pz + Math.cos(dir) * mz.ahead };
  }
  /** 화면을 흔든다(맞았을 때 크게, 맞혔을 때 작게). */
  shake(amount: number) { this.shakeAmount = Math.max(this.shakeAmount, amount * this.shakeScale); }

  /** 화면 좌표(캔버스 기준 px)가 가리키는 바닥 지점. 하늘을 가리키면 null. */
  pick(px: number, py: number): { x: number; z: number } | null {
    if (!this.width || !this.height) return null;
    this.ray.setFromCamera(new T.Vector2((px / this.width) * 2 - 1, -(py / this.height) * 2 + 1), this.camera);
    return this.ray.ray.intersectPlane(this.ground, this.hit) ? { x: this.hit.x, z: this.hit.z } : null;
  }

  /** 건물 안이면 바깥 출입문(나가는 문) 가운데(세상 좌표). 밖이거나 실내 그림이 아직 없으면 null. */
  exitPoint(): { x: number; z: number } | null { return this.view?.exitPoint() ?? null; }
  /** 지금 화면 크기(px). */
  get size() { return { w: this.width, h: this.height }; }

  /** pick의 반대: 바닥(y = 0)의 한 점이 화면 어디(px)에 보이는가. 자동 확인 스크립트가 좀비를 클릭할 때 쓴다. */
  toScreen(x: number, z: number): { x: number; y: number } {
    const v = this.hit.set(x, 0, z).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height };
  }

  private resize() {
    const { w, h } = sizeOf(this.renderer.domElement);
    if (!w || !h || (w === this.width && h === this.height)) return;
    this.width = w; this.height = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // 세로로 긴 화면(휴대폰)은 좌우가 좁아지므로, 가로로 보이는 폭이 화면비 1.3일 때만큼 되도록 시야각을 넓힌다.
    const minAspect = 1.3, half = (CAMERA.fov / 2) * (Math.PI / 180);
    this.camera.fov = this.camera.aspect >= minAspect ? CAMERA.fov : Math.min(64, (2 * Math.atan(Math.tan(half) * (minAspect / this.camera.aspect)) * 180) / Math.PI);
    this.camera.updateProjectionMatrix();
  }

  /** building: 건설 모드(상한 구조물의 막대를 모두 보인다). */
  render(player: Player, aim: { x: number; z: number } | null, dt: number, zombies: readonly Zombie[] = [], building = false, hold?: HoldPose) {
    this.resize();
    this.time += dt;
    // 프레임 시간(13단계): 성능 표시와 auto 품질 내리기가 쓴다. 바깥을 그릴 때만 auto가 본다(실내는 훨씬 가볍다).
    const now = performance.now();
    if (this.lastFrameAt) {
      const ms = now - this.lastFrameAt;
      this.meter.push(ms);
      if (this.choice === 'auto' && !this.inside && this.autoQ.frame(ms, ms / 1000)) {
        const lower = lowerLevel(this.level);
        if (lower) { this.autoQ.steps++; this.setLevel(lower); }
        this.autoQ.reset();
      }
    }
    this.lastFrameAt = now;
    poseSurvivor(this.survivor, player, dt, hold);
    // 차를 타고 있으면 생존자는 차 안이라 보이지 않는다.
    this.survivor.root.visible = !this.driving && !this.aboard;
    // 보도 연석을 오르내릴 때 높이를 부드럽게 맞춘다(보이기만 하는 높이, 충돌과 상관없다). 감시탑을 오르내릴 때는
    // 천천히(사다리를 타는 만큼) 올라가고 내려온다.
    const root = this.survivor.root;
    if (player.asleep) {
      // 자는 중(7단계): 몸은 침대 옆에 서 있지만(좀비가 그 자리를 노린다), 그림은 침대 위에 눕힌다. 발이 남쪽.
      // 쉘터 안의 침대(24단계)도 머리가 북쪽이다.
      const home = this.inside?.home ? { x: this.inside.ox + this.inside.home.bed.x, z: this.inside.oz + this.inside.home.bed.z } : null;
      if (home) root.position.set(home.x, 0.62, home.z + 0.86);
      else root.position.set(BED.x, this.surface(BED.x, BED.z) + 0.62, BED.z + 0.86);
    } else {
      const ground = this.surface(player.x, player.z) + player.perch;
      const climb = Math.abs(ground - root.position.y) > 0.5 ? 2.6 : 14;
      root.position.y = this.placed ? root.position.y + (ground - root.position.y) * Math.min(1, dt * climb) : ground;
    }
    // 몸 둘레의 약한 빛: 몸 앞 1m, 머리 위(밤과 건물 안에서만, setDaylight).
    this.lantern.position.set(player.x + Math.sin(player.facing) * 1.1, this.surface(player.x, player.z) + player.perch + 2.6, player.z + Math.cos(player.facing) * 1.1);
    // 손전등(15단계): 건물 안은 낮에도 어두워 빛이 드러난다.
    this.torch.update(dt, player.x, this.surface(player.x, player.z) + player.perch, player.z, player.facing, Math.max(this.daylight?.dark ?? 0, this.inside ? this.inside.mood.dark : 0), this.inside ? 0 : this.haze);

    // 카메라: 플레이어보다 바라보는 쪽으로 조금 앞을 보고, 첫 프레임은 바로 그 자리에서 시작한다.
    // 차를 타면(11단계) 가는 쪽으로 빠르기만큼 앞을 본다(후진이면 뒤를 조금). 빠를수록 조금 물러선다.
    const d = this.driving;
    const ahead = d ? Math.max(-3, Math.min(CAMERA.driveAhead, d.speed * 0.45)) : this.inside ? CAMERA.lookAhead * 0.45 : CAMERA.lookAhead;
    const dir = d ? d.heading : player.facing, ox = d ? d.x : player.x, oz = d ? d.z : player.z;
    const sight = d ? null : this.sight;
    const tx = ox + (sight ? sight.x : Math.sin(dir) * ahead), tz = oz + (sight ? sight.z : Math.cos(dir) * ahead);
    const speedWant = d ? 1 + CAMERA.driveZoom * Math.min(1, Math.abs(d.speed) / 14) : 1;
    this.speedZoom += (speedWant - this.speedZoom) * Math.min(1, dt * 1.5);
    const k = this.placed ? 1 - Math.exp(-CAMERA.follow * dt) : 1;
    this.focus.x += (tx - this.focus.x) * k;
    this.focus.z += (tz - this.focus.z) * k;
    this.placed = true;
    this.zoom += (this.zoomTarget * (sight?.zoom ?? 1) - this.zoom) * Math.min(1, dt * 3);
    const pitchWant = this.inside ? INDOOR.pitch : CAMERA.pitch;
    this.pitch += (pitchWant - this.pitch) * Math.min(1, dt * 3);
    const dist = CAMERA.distance * this.zoom * this.speedZoom, flat = Math.cos(this.pitch) * dist;
    // 흔들림: 짧게 덜컥이다 빠르게 잦아든다.
    const sk = this.shakeAmount, jx = sk ? Math.sin(this.time * 71) * sk : 0, jz = sk ? Math.cos(this.time * 53) * sk : 0;
    this.shakeAmount = Math.max(0, sk - dt * 1.6);
    this.camera.position.set(this.focus.x + Math.sin(CAMERA.yaw) * flat + jx, Math.sin(this.pitch) * dist, this.focus.z + Math.cos(CAMERA.yaw) * flat + jz);
    this.camera.lookAt(this.focus.x + jx, 0.8, this.focus.z + jz);
    this.camera.updateMatrixWorld();
    // 생존자(차를 탔으면 차)를 가리는 잎을 비운다.
    const mid = this.leafEye.set(ox, 1, oz).applyMatrix4(this.camera.matrixWorldInverse);
    leafWindow.value.set(mid.x, mid.y, mid.z, this.inside ? 0 : 1);
    this.view3d.setFromProjectionMatrix(this.viewProj.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));

    this.aimSun();

    if (this.inside) {
      if (this.view) {
        const day = 1 - (this.daylight?.dark ?? 0);
        this.view.update(dt, player.x, player.z, day, id => { const s = this.doorOpen.get(id); return s === undefined || s; }, this.snapView);
        this.snapView = false;
        this.placeRoomLights(player.x, player.z);
      }
    } else {
      this.fadeOccluders(player.x, player.z, dt);
      this.chunks.update(this.focus.x, this.focus.z, RENDER.viewDist, this.view3d);
      this.landmarks.update(dt, this.focus.x, this.focus.z, this.lampNow, this.time, this.camera);
      // 13단계 꾸밈: 품질 단계의 거리 안 칸만, 가로등은 밤에만.
      this.cover.update(this.focus.x, this.focus.z, this.profile.cover.radius);
      this.roadside.update(this.focus.x, this.focus.z, this.profile.roadside);
      this.streetLights.update(this.lampNow, this.focus.x, this.focus.z, this.time, this.profile, this.camera, Math.max(0, Math.min(1, (this.rig.lampGap(this.focus.x, this.focus.z, this.seen) + 14) / 6)), this.haze);
      // 지역 안개(10단계): 배율이 바뀌는 동안만 안개를 다시 맞춘다.
      if (Math.abs(this.fogTarget - this.fogScale) > 1e-3) {
        this.fogScale += (this.fogTarget - this.fogScale) * Math.min(1, dt * 0.8);
        if (Math.abs(this.fogTarget - this.fogScale) < 0.005) this.fogScale = this.fogTarget;
        if (this.daylight) this.setDaylight(this.daylight);
      }
    }
    this.bolt = this.bolt < 0.01 ? 0 : this.bolt * Math.exp(-dt * 4.5);
    this.rain.update(dt, this.inside ? 0 : this.rainNow, this.daylight?.dark ?? 0, this.focus.x, this.focus.z, this.profile.rain);
    this.mist.update(dt, this.inside ? 0 : this.daylight?.mist ?? 0, this.scene.background as T.Color, this.focus.x, this.focus.z, this.profile.light.mist);
    const wet = Math.min(1, this.rainNow * 1.25), was = wetness.wet.value;
    wetness.wet.value = this.soaked ? was + Math.max(-dt * 0.015, Math.min(dt * 0.05, wet - was)) : wet;
    this.soaked = true;
    wetness.sky.value.copy(this.scene.background as T.Color).multiplyScalar(0.13 + 0.3 * (this.daylight?.dark ?? 0) + this.bolt * 0.4);
    this.entrances.update(dt);
    this.loot.update(dt, this.focus.x, this.focus.z, this.view3d);
    this.lying.update(dt);
    this.zombies.sync(zombies, dt, this.time, this.focus);
    this.fx.update(dt, this.surface);
    this.thrown.update(dt, this.time, this.focus.x, this.focus.z, zombies);
    this.structures.update(dt, player.x, player.z, this.camera, building);
    this.cars?.sync(this.carList, this.driving, dt, this.time, this.daylight?.dark ?? 0, this.focus.x, this.focus.z);
    this.reticle.visible = !!aim;
    if (aim) this.reticle.position.set(aim.x, this.surface(aim.x, aim.z), aim.z);

    // 조명: 지금 켜진 것을 모두 담는 가장 작은 구성을 쓴다(art/lights.ts). 빠지는 빛이 없어 구성이 바뀌어도 티가 나지 않는다.
    const view = this.seen = viewRadius(this.camera.fov, this.camera.aspect, this.pitch, dist);
    const dim = (this.daylight?.dark ?? 0) > 0 || this.lampNow > 0;
    this.rig.use(pickSet({ inside: !!this.inside, dim, near: this.rig.nearLamps(this.focus.x, this.focus.z, view), spot: this.rig.spotLit, street: !this.inside && this.streetLights.lead.intensity > 0.01 }));
    if (this.rig.update(this.focus.x, this.focus.z, view)) this.shadowPace.reset();
    if (this.warmIn !== null && (this.warmIn -= dt) <= 0) this.warmIn = this.rig.warm(this.renderer, this.camera) ? 0.3 : null;
    // 운전 중에는 차 그림자가 차를 따라가야 하므로 매 프레임 그린다.
    if (this.shadowPace.due(this.driving ? 1 : this.profile.shadowEvery, this.focus.x, this.focus.z, this.inside?.id ?? null)) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * 그림자 범위가 초점을 따라가게 해를 옮긴다. 그림자 지도의 칸에 맞춰 끊어 옮겨야 걸을 때 그림자 가장자리가 자글거리지 않는다.
   */
  private aimSun() {
    const { sunDir: d, sunSide: side, sunUp: up, focus } = this, cam = this.sun.shadow.camera;
    // 해가 낮을수록 같은 상자가 땅을 앞뒤로 길게 덮어 화면 밖 물건까지 그린다. 덮는 땅이 늘 비슷하도록 상자를 줄인다(그림자도 또렷해진다).
    const tall = Math.min(24, Math.ceil((28.6 * d.y + 3 * Math.hypot(d.x, d.z)) * 2) / 2);
    if (cam.top !== tall) { cam.top = tall; cam.bottom = -tall; cam.updateProjectionMatrix(); }
    const cell = 48 / this.profile.shadowMap, row = (tall * 2) / this.profile.shadowMap;
    side.set(d.z, 0, -d.x).normalize(); up.crossVectors(d, side);
    const a = focus.x * side.x + focus.z * side.z, b = focus.x * up.x + focus.z * up.z;
    const da = Math.round(a / cell) * cell - a, db = Math.round(b / row) * row - b;
    const t = this.sun.target.position.set(focus.x, 0, focus.z).addScaledVector(side, da).addScaledVector(up, db);
    this.sun.position.copy(t).addScaledVector(d, 50);
    // 보조광은 늘 해의 반대쪽에서 낮게 온다.
    this.fill.position.set(-d.x * 36, 14, -d.z * 36);
  }

  /** 비와 안개로 빛이 흩어지는 정도(0~1). */
  private get haze() { return Math.max(this.rainNow * 0.6, this.daylight?.mist ?? 0); }

  dispose() {
    this.disposed = true;
    // 짓다 만 장면(build를 끝까지 돌리기 전에 화면을 떠났다)에는 아직 없는 것이 있다.
    this.mist?.dispose();
    for (const v of this.views.values()) v.dispose();
    this.zombies?.dispose();
    this.fx?.dispose();
    this.lying?.dispose();
    this.structures?.dispose();
    this.supply?.dispose();
    this.rescue?.dispose(); this.thrown?.dispose();
    this.telegraph?.dispose();
    this.cars?.dispose();
    const textures = new Set<T.Texture>();
    this.scene.traverse(o => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose();
        const list = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of list) { const map = (m as T.MeshStandardMaterial).map; if (map) textures.add(map); m.dispose(); }
      }
    });
    textures.forEach(t => t.dispose());
    clearMaterials();
    clearRegionArt();
    clearSurface();
    this.sun.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
