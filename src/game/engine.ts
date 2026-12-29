import * as THREE from 'three';
import { getWeaponDef, WEAPON_CATALOG } from '../data/equipment';
import { CAMP_FACILITIES, FLAG_PLACEMENTS, getBiomeFieldRock, OUTCROPS, worldToGPS } from '../data/geology';
import { MINERALS } from '../data/minerals';
import { WORLD_LOCATIONS } from '../data/worldLocations';
import type {
  CharacterCustomization,
  ControlMode,
  DrillHole,
  EngineCallbacks,
  GameSettings,
  InteractionPrompt,
  PlayerSnapshot,
  RadarEntity,
  ToolId,
  VehicleKind,
  WeaponId,
  WeaponInventoryItem,
  WorldWeatherState,
} from '../types/game';
import {
  animateFlagCloth,
  type AnimatedFlag,
  createExpeditionTent,
  createFirstPersonTools,
  createIKIUFlag,
  createMineAdit,
  createMountainBanner,
  createOutcropMesh,
  createSkyDome,
  createSolarStation,
} from './assets';
import { AtmosphereController } from './atmosphere';
import { GeoAudioEngine } from './audio';
import {
  type AirportBuildResult,
  type ArticulatedAirplane,
  type ArticulatedHelicopter,
  createExpeditionAirport,
  createExplorationAirplane,
  createFirstPersonWeapons,
  createRpgRocketMesh,
  createUtilityHelicopter,
  type FirstPersonWeaponRig,
} from './combatAndAir';
import { createEnterableLaboratory, type LabBuildingResult } from './laboratory';
import {
  AIRPORT_POS,
  BASE_HELIPAD_POS,
  createWaterSystem,
  distanceToRiver,
  getRegionAt,
  isNavigableWater,
  lakeDistanceFactor,
  PLAYABLE_RADIUS,
  riverCenterX,
  terrainHeightAt,
  terrainNormalAt,
  WATER_LEVEL,
} from './terrain';
import { createProceduralTextures, type ProceduralTextures } from './textures';
import {
  type ArticulatedBoat,
  type ArticulatedDrone,
  type ArticulatedTruck,
  createDrillRig,
  createDriveableTruck,
  createExtraFirstPersonTools,
  createMineralCluster,
  createRiverDock,
  createSurveyBoat,
  createSurveyDrone,
  createVehicleGarage,
} from './vehicles';
import { createHumanRig } from './characterMesh';
import {
  createOutdoorEnvMap,
  createWorldShaderUniforms,
  type WorldShaderUniforms,
} from './shaders';
import { SpatialHash } from './spatialIndex';
import { WorldChunkStreamer } from './worldChunks';
import { type ClimbableLadder, WorldPopulationManager } from './worldPopulation';
import { buildDistantWorldLandmarks } from './worldProps';

interface CylinderObstacle {
  x: number;
  z: number;
  r: number;
}

interface InteractableNode {
  id: string;
  kind: InteractionPrompt['kind'];
  title: string;
  subtitle: string;
  actionLabel: string;
  x: number;
  y: number;
  z: number;
  maxDist: number;
  outcropId?: string;
  mineralId?: string;
  drillHoleId?: string;
  labWorkstation?: InteractionPrompt['labWorkstation'];
  locationId?: string;
}

interface ChipParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

interface DroppedSpecimen {
  id: string;
  outcropId: string;
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  grounded: boolean;
}

// Pre-allocated math helpers (zero GC inside animation loop)
const _vec3 = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _vMu = new THREE.Vector3();
const _vFwd = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vCam = new THREE.Vector3();
const _vAimStart = new THREE.Vector3();
const _vAimTarget = new THREE.Vector3();
const _vConv = new THREE.Vector3();
const _vLoc = new THREE.Vector3();
const _vStep = new THREE.Vector3();
const _qTmp = new THREE.Quaternion();
const _qInv = new THREE.Quaternion();

export class GeoFrontierEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextures;
  private audio: GeoAudioEngine;
  private atmosphere!: AtmosphereController;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;

  private skyUniforms!: ReturnType<typeof createSkyDome>['uniforms'];
  private worldUniforms: WorldShaderUniforms = createWorldShaderUniforms();
  private outdoorEnvMap: THREE.Texture | null = null;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private fog!: THREE.FogExp2;
  private headlamp!: THREE.PointLight;
  private waterGroup!: THREE.Group;
  private waterTexture: THREE.Texture | null = null;
  private chunkStreamer!: WorldChunkStreamer;
  private labBuilding!: LabBuildingResult;
  private labPos = { x: 13, z: 20, y: 1.85 };
  private inUndergroundMine = false;
  private droppedSpecimens: DroppedSpecimen[] = [];
  private discoveredLocations = new Set<string>(['loc_base_camp', 'loc_river_dock', 'loc_alborz_airfield']);
  private discoveryTimer = 0;

  private flags: AnimatedFlag[] = [];
  private tools!: Record<ToolId, THREE.Group>;
  private toolPivot: THREE.Group;
  private weaponPivot: THREE.Group;
  private weaponsMap!: Record<WeaponId, FirstPersonWeaponRig>;
  private chipParticles: ChipParticle[] = [];
  private shellCasings: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3; life: number }> = [];
  private playerTracers: Array<{ mesh: THREE.Mesh; life: number }> = [];
  private impactPuffs: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3; life: number; maxLife: number; growRate: number }> = [];
  private splashRings: Array<{ mesh: THREE.Mesh; life: number; maxLife: number }> = [];
  private activeRockets: Array<{ mesh: THREE.Group; dir: THREE.Vector3; speed: number; traveled: number; maxRange: number }> = [];
  private activeExplosions: Array<{ mesh: THREE.Mesh; ring: THREE.Mesh; life: number; maxLife: number }> = [];
  private steamParticles: Array<{ mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; phase: number }> = [];
  private lastArmoredToastAt = 0;

  // Shared pooled geometries/materials for zero per-shot GPU allocations
  private sharedChipGeo = new THREE.IcosahedronGeometry(0.05, 0);
  private sharedChipMat = new THREE.MeshStandardMaterial({ color: 0xcabca0, roughness: 0.85 });
  private sharedShellGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.022, 6);
  private sharedShellMat = new THREE.MeshStandardMaterial({ color: 0xdfb14c, metalness: 0.9, roughness: 0.25 });
  private sharedTracerGeo = (() => {
    const g = new THREE.CylinderGeometry(0.015, 0.015, 1.0, 4);
    g.rotateX(Math.PI / 2);
    return g;
  })();
  private sharedHeavyTracerGeo = (() => {
    const g = new THREE.CylinderGeometry(0.036, 0.024, 1.0, 6);
    g.rotateX(Math.PI / 2);
    return g;
  })();
  private sharedImpactGeo = new THREE.IcosahedronGeometry(0.16, 0);
  private sharedSplashRingGeo = (() => {
    const g = new THREE.RingGeometry(0.22, 0.42, 16);
    g.rotateX(-Math.PI / 2);
    return g;
  })();
  private sharedExplosionGeo = new THREE.SphereGeometry(1, 14, 10);
  private sharedExplosionRingGeo = (() => {
    const g = new THREE.TorusGeometry(1, 0.14, 6, 20);
    g.rotateX(Math.PI / 2);
    return g;
  })();

  private obstacles: CylinderObstacle[] = [];
  private interactables: InteractableNode[] = [];
  private obstacleHash = new SpatialHash<CylinderObstacle>(48);
  private interactableHash = new SpatialHash<InteractableNode>(48);
  private nearbyObstacles: CylinderObstacle[] = [];
  private nearbyInteractables: InteractableNode[] = [];
  private keys = new Set<string>();

  // Dynamic open-world fleet, aircraft & rigs
  private truck!: ArticulatedTruck;
  private boat!: ArticulatedBoat;
  private drone!: ArticulatedDrone;
  private airport!: AirportBuildResult;
  private airplane!: ArticulatedAirplane;
  private helicopter!: ArticulatedHelicopter;
  private drillRigGroup = new THREE.Group();
  private spawnedDrillIds = new Set<string>();
  private mineralMeshes = new Map<string, THREE.Group>();
  private population!: WorldPopulationManager;
  private driverTruckSeat = new THREE.Group();
  private driverBoatSeat = new THREE.Group();
  private pilotPlaneSeat = new THREE.Group();
  private pilotHeliSeat = new THREE.Group();
  private nearbyHostileAlert: 'calm' | 'suspicious' | 'alert' = 'calm';
  private scannerTier = 1;

  private controlMode: ControlMode = 'foot';
  private truckState = { x: 2.5, z: 32, yaw: -0.62, speed: 0, steer: 0, fuel: 100, health: 100, engineOn: true };
  private truckPitchSmooth = 0;
  private truckRollSmooth = 0;
  private boatState = { x: riverCenterX(18), z: 18, yaw: Math.PI, speed: 0, fuel: 100, health: 100, engineOn: true };
  private droneState = { x: 0, y: 18, z: 24, yaw: 0, fuel: 100, health: 100 };
  private airplaneState = {
    x: AIRPORT_POS.x,
    y: terrainHeightAt(AIRPORT_POS.x, AIRPORT_POS.z + 32),
    z: AIRPORT_POS.z + 32,
    yaw: Math.PI,
    speed: 0,
    throttle: 0,
    bankRoll: 0,
    pitchTilt: 0,
    fuel: 100,
    health: 100,
    engineOn: true,
  };
  private helicopterState = {
    x: BASE_HELIPAD_POS.x,
    y: terrainHeightAt(BASE_HELIPAD_POS.x, BASE_HELIPAD_POS.z),
    z: BASE_HELIPAD_POS.z,
    yaw: 0.4,
    forwardSpeed: 0,
    rotorRpm: 0,
    pitchTilt: 0,
    bankRoll: 0,
    fuel: 100,
    health: 100,
    engineOn: true,
  };

  // Combat & Firearm State
  private combatMode = false;
  private activeWeapon: WeaponId = 'carbine';
  private weaponInventory: Record<WeaponId, WeaponInventoryItem> = {
    carbine: { id: 'carbine', unlocked: true, magAmmo: 30, reserveAmmo: 150 },
    scattergun: { id: 'scattergun', unlocked: true, magAmmo: 8, reserveAmmo: 40 },
    pistol: { id: 'pistol', unlocked: true, magAmmo: 15, reserveAmmo: 60 },
    pulse: { id: 'pulse', unlocked: false, magAmmo: 60, reserveAmmo: 180 },
    rpg: { id: 'rpg', unlocked: true, magAmmo: 1, reserveAmmo: 10 },
  };
  private fireCooldown = 0;
  private reloadTimer = 0;
  private weaponRecoil = 0;
  private boltKick = 0;
  private muzzleFlashTimer = 0;
  private vehicleMuzzleFlashTimer = 0;
  private vehicleRecoil = 0;
  private vehicleShake = 0;
  private planeGunToggle = false;
  private isAiming = false;
  private mobileAiming = false;
  private isFiringHeld = false;
  private mobileFiringHeld = false;

  // State
  private mode: 'menu' | 'playing' | 'paused' = 'menu';
  private activeTool: ToolId = 'hammer';
  private timeHours = 9.25;
  private settings: GameSettings = {
    mouseSensitivity: 1.0,
    invertY: false,
    masterVolume: 0.6,
    muted: false,
    graphicsQuality: 'balanced',
    daySpeedMultiplier: 1.0,
  };

  // Player kinematics (strictly Y-up world, roll locked to 0)
  private px = -2;
  private py = 2;
  private pz = 36;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private yaw = 0.14;
  private pitch = -0.04;
  private grounded = true;
  private crouching = false;
  private currentEyeHeight = 1.72;
  private headBobPhase = 0;
  private footstepAccum = 0;
  private toolSwingTime = 0;
  private currentPrompt: InteractionPrompt | null = null;
  private hudTimer = 0;
  private shadowFrame = 0;
  private vehicleSyncTimer = 0;
  private fpsSamples = 0;
  private fpsAccum = 0;
  private lastFps = 60;

  // Input flags
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private mobileMoveX = 0;
  private mobileMoveY = 0;
  private mobileSprint = false;
  private mobileDroneLift = 0;
  private mobileFlightLift = 0;
  private vehicleLookPitchOffset = 0;
  private dragClimbInput = 0;
  private dragBankInput = 0;
  private activeLadder: ClimbableLadder | null = null;
  private ladderStepAccum = 0;
  private lastLadderToastAt = 0;

  // Loop management
  private frameId = 0;
  private disposed = false;
  private lastTimeMs = 0;
  private elapsed = 0;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.audio = new GeoAudioEngine();

    // Detect software WebGL strictly from renderer string
    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.0));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#bed3e2');
    this.fog = new THREE.FogExp2(0xbed3e2, 0.00145);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(
      66,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.1,
      1650
    );
    // Enforce upright world vertical axis & YXZ Euler order (prevents roll/horizon tilt permanently)
    this.camera.up.set(0, 1, 0);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.headlamp = new THREE.PointLight(0xfff1d0, 0, 24, 1.5);
    this.camera.add(this.headlamp);
    this.scene.add(this.camera);

    this.outdoorEnvMap = createOutdoorEnvMap(this.renderer);
    this.scene.environment = this.outdoorEnvMap;
    this.scene.environmentIntensity = 0.92;

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    this.toolPivot = new THREE.Group();
    this.camera.add(this.toolPivot);
    this.weaponPivot = new THREE.Group();
    this.weaponPivot.visible = false;
    this.camera.add(this.weaponPivot);

    this.setupLightingAndSky();
    this.atmosphere = new AtmosphereController(this.scene);
    this.population = new WorldPopulationManager(this.scene, this.textures);
    this.buildWorld();
    this.setupTools();
    this.setupWeapons();
    this.bindEvents();

    this.py = terrainHeightAt(this.px, this.pz);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTimeMs = performance.now();
    this.tick();
  }

  /** Guarantees level horizon: roll is ALWAYS strictly 0, up vector strictly (0, 1, 0) */
  private applyCameraOrientation(yaw: number, pitch: number): void {
    const clampedPitch = THREE.MathUtils.clamp(pitch, -1.25, 1.25);
    this.camera.up.set(0, 1, 0);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(clampedPitch, yaw, 0, 'YXZ');
  }

  private setupLightingAndSky(): void {
    const sky = createSkyDome();
    this.skyUniforms = sky.uniforms;
    this.scene.add(sky.mesh);

    this.hemiLight = new THREE.HemisphereLight(0xa8cde8, 0x7c6a50, 0.88);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff2d4, 2.35);
    this.sunLight.position.set(62, 74, 48);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 512;
    this.sunLight.shadow.mapSize.height = 512;
    const d = 58;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 320;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.024;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const fill = new THREE.DirectionalLight(0x88a9cc, 0.48);
    fill.position.set(-55, 36, -45);
    this.scene.add(fill);
  }

  private buildWorld(): void {
    // Dynamic 2.4 km × 2.4 km chunk-streamed LOD terrain with world-space macro/strata PBR shader
    this.chunkStreamer = new WorldChunkStreamer(
      this.scene,
      this.textures,
      this.isSoftwareGl,
      this.worldUniforms
    );
    this.chunkStreamer.update(this.px, this.pz, true);

    // Huge river + navigable mountain lake + eastern coastal sea with animated Fresnel/glitter shader
    this.waterGroup = createWaterSystem(this.textures.waterNormal, this.worldUniforms);
    this.scene.add(this.waterGroup);
    const firstWater = this.waterGroup.children[0] as THREE.Mesh | undefined;
    if (firstWater && firstWater.material instanceof THREE.MeshPhysicalMaterial) {
      this.waterTexture = firstWater.material.map;
    }

    // Distant landmarks (settlement, active mine, abandoned district, lake/desert/forest camps, underground gallery)
    const distant = buildDistantWorldLandmarks(this.scene, this.textures);
    this.obstacles.push(...distant.obstacles);

    // Lake second pier near Lake Research Camp (132, 182)
    const lakePier = createRiverDock(this.textures);
    lakePier.position.set(148, WATER_LEVEL - 0.05, 198);
    lakePier.rotation.y = Math.PI * 0.45;
    this.scene.add(lakePier);
    this.interactables.push({
      id: 'lake_dock',
      kind: 'dock',
      title: 'اسکله دریاچه بزرگ کوهستانی',
      subtitle: 'دسترسی مستقیم به آب‌های آزاد دریاچه',
      actionLabel: 'سوار شدن به قایق',
      x: 148,
      y: WATER_LEVEL + 0.9,
      z: 198,
      maxDist: 8.5,
    });

    // Underground exit portal inside the mine gallery
    this.interactables.push({
      id: 'ug_exit_portal',
      kind: 'underground_portal',
      title: 'خروجی تونل به سطح زمین',
      subtitle: 'بازگشت به دهانه معدن متروکه',
      actionLabel: 'خروج از معدن زیرزمینی',
      x: 65,
      y: -78.2,
      z: -42.5,
      maxDist: 5.5,
    });

    // Rich mineralized vein interactable inside the underground mine gallery
    this.interactables.push({
      id: 'out_ug_vein',
      kind: 'outcrop',
      title: 'رگه غنی کالکوپیریت-طلا (زیرزمینی)',
      subtitle: 'کانی‌سازی سولفیدی دست‌نخورده در عمق معدن',
      actionLabel: 'بررسی و نمونه‌برداری با چکش',
      x: 65.6,
      y: -78.6,
      z: -83.8,
      maxDist: 5.8,
      outcropId: 'out_ug',
    });

    // Distant biome landmarks & remote field camps interactables
    const addWorldNode = (
      id: string,
      kind: InteractionPrompt['kind'],
      title: string,
      subtitle: string,
      actionLabel: string,
      x: number,
      z: number,
      maxDist = 7.5
    ) => {
      const y = Math.max(WATER_LEVEL + 0.5, terrainHeightAt(x, z)) + 1.4;
      this.interactables.push({ id, kind, title, subtitle, actionLabel, x, y, z, maxDist });
    };

    addWorldNode('lm_settlement', 'landmark', 'روستای معدنی سنگ‌دره', 'سکونتگاه محلی و برج آب ارتفاعات غربی', 'ثبت گزارش روستا', -195, 82, 11);
    addWorldNode('lm_active_mine', 'landmark', 'معدن روباز فعال قزوین', 'کارخانه فرآوری، سیلوها و پله‌های استخراج مس پورفیری', 'ثبت مشاهدات معدن فعال', -376, -256, 12);
    addWorldNode('lm_abandoned_east', 'landmark', 'بخش معدن متروکه شرق', 'بقایای کوره ذوب تاریخی و زون اسکارن قدیمی', 'ثبت گزارش معدن متروکه', 350, -280, 11);
    addWorldNode('lm_lake_camp', 'tent', 'چادر پژوهشی دریاچه بزرگ', 'پایگاه استراحت و پایش هیدروژئوشیمی کرانه دریاچه', 'استراحت در چادر دریاچه', 126, 182, 6.2);
    addWorldNode('lm_desert_camp', 'tent', 'ایستگاه اکتشاف بیابان شرقی', 'پایگاه بررسی حوضه تبخیری گچ و هالیت', 'استراحت در ایستگاه بیابانی', 460, 275, 6.5);
    addWorldNode('lm_forest_camp', 'tent', 'اردوگاه جنگل کوهستانی', 'پایش پوشش گیاهی و افق‌های خاک پنهان جنوب', 'استراحت در اردوگاه جنگلی', 15, 245, 5.8);
    addWorldNode('lm_plateau_camp', 'tent', 'پناهگاه پژوهشی دره فسیل', 'ایستگاه مطالعات چینه‌شناسی فلات مرتفع', 'استراحت در پناهگاه فلات', -266, 326, 6.0);
    addWorldNode('lm_coastal_beacon', 'landmark', 'فانوس و اسکله ساحل شرقی', 'پایش زمین‌شناسی کرانه دریای شرقی', 'ثبت مشاهدات ساحلی', 615, -35, 9.0);
    addWorldNode('lm_hidden_quartz', 'landmark', 'صخره‌های کوارتز-طلای پنهان', 'رخنمون رگه اپی‌گرمایی طلای پنهان در دره غربی', 'ثبت مشاهدات کانی‌زایی پنهان', -480, 185, 8.5);

    const addFacility = (
      obj: THREE.Object3D,
      x: number,
      z: number,
      rotY: number,
      colR: number,
      interactable?: Omit<InteractableNode, 'x' | 'y' | 'z'>
    ) => {
      const y = terrainHeightAt(x, z);
      obj.position.set(x, y, z);
      obj.rotation.set(0, rotY, 0);
      this.scene.add(obj);
      if (colR > 0) this.obstacles.push({ x, z, r: colR });
      if (interactable) {
        this.interactables.push({ ...interactable, x, y: y + 1.5, z });
      }
    };

    addFacility(
      createExpeditionTent(this.textures, true),
      CAMP_FACILITIES.hqTent.x,
      CAMP_FACILITIES.hqTent.z,
      0.52,
      2.8,
      {
        id: CAMP_FACILITIES.hqTent.id,
        kind: 'station',
        title: 'چادر فرماندهی اکتشاف',
        subtitle: 'مرکز مأموریت و نقشه‌های IKIU',
        actionLabel: 'ثبت گزارش پایگاه اصلی',
        maxDist: 6.2,
      }
    );

    addFacility(
      createExpeditionTent(this.textures, false),
      CAMP_FACILITIES.sleepTent.x,
      CAMP_FACILITIES.sleepTent.z,
      0.28,
      2.0,
      {
        id: CAMP_FACILITIES.sleepTent.id,
        kind: 'tent',
        title: 'چادر استراحت صحرایی',
        subtitle: 'بازیابی انرژی، آب بدن و سلامت',
        actionLabel: 'استراحت (افزایش انرژی)',
        maxDist: 5.2,
      }
    );

    // Physically Enterable 3D Research Laboratory Building (with 6 real workstations inside!)
    this.labBuilding = createEnterableLaboratory(this.textures);
    this.labPos.x = CAMP_FACILITIES.lab.x + 2.5;
    this.labPos.z = CAMP_FACILITIES.lab.z - 2.0;
    this.labPos.y = terrainHeightAt(this.labPos.x, this.labPos.z);
    this.labBuilding.group.position.set(this.labPos.x, this.labPos.y, this.labPos.z);
    this.scene.add(this.labBuilding.group);

    for (const st of this.labBuilding.stations) {
      this.interactables.push({
        id: `lab_ws_${st.id}`,
        kind: 'lab_station',
        labWorkstation: st.id,
        title: st.title,
        subtitle: st.subtitle,
        actionLabel: st.actionLabel,
        x: this.labPos.x + st.localX,
        y: this.labPos.y + 1.15,
        z: this.labPos.z + st.localZ,
        maxDist: 3.1,
      });
    }

    // Driveable articulated 4x4 Geological Expedition Truck
    this.truck = createDriveableTruck(this.textures);
    this.truck.group.rotation.order = 'YXZ';
    this.alignTruckToTerrain(this.truckState.x, this.truckState.z, this.truckState.yaw, 0, true);
    this.driverTruckSeat.position.set(0.38, 0.72, -0.02);
    this.driverTruckSeat.scale.setScalar(0.55);
    this.truck.group.add(this.driverTruckSeat);
    this.scene.add(this.truck.group);

    // Open-Bay Vehicle Garage & Equipment Depot
    addFacility(
      createVehicleGarage(this.textures),
      15.5,
      30.5,
      -0.36,
      0,
      {
        id: 'camp_garage',
        kind: 'garage',
        title: 'پارکینگ ناوگان و انبار تجهیزات',
        subtitle: 'تعمیر، سوخت‌گیری و مدیریت خودرو، قایق و پهپاد',
        actionLabel: 'مدیریت ناوگان',
        maxDist: 7.0,
      }
    );

    // Wooden River Research Dock + Floating Geological Survey Boat
    const dockZ = 18;
    const dockX = riverCenterX(dockZ) - 4.4;
    const dock = createRiverDock(this.textures);
    dock.position.set(dockX, WATER_LEVEL - 0.05, dockZ);
    this.scene.add(dock);
    this.interactables.push({
      id: 'river_dock',
      kind: 'dock',
      title: 'اسکله چوبی پژوهشی رودخانه',
      subtitle: 'محل پهلوگیری قایق و نمونه‌برداری آبراهه',
      actionLabel: 'سوار شدن به قایق پیمایش',
      x: dockX,
      y: WATER_LEVEL + 0.9,
      z: dockZ,
      maxDist: 6.5,
    });

    this.boatState.x = riverCenterX(dockZ);
    this.boatState.z = dockZ;
    this.boat = createSurveyBoat(this.textures);
    this.boat.group.position.set(this.boatState.x, WATER_LEVEL - 0.08, this.boatState.z);
    this.boat.group.rotation.set(0, this.boatState.yaw, 0);
    this.driverBoatSeat.position.set(0, 0.45, -0.05);
    this.driverBoatSeat.scale.setScalar(0.75);
    this.boat.group.add(this.driverBoatSeat);
    this.scene.add(this.boat.group);

    // Aerial Survey Drone (appears in world when airborne)
    this.drone = createSurveyDrone();
    this.drone.group.visible = false;
    this.scene.add(this.drone.group);

    // Physical Expedition Airport (runway, apron, hangar, control tower, fuel tanks, helipad + Base Camp Helipad)
    this.airport = createExpeditionAirport(this.textures);
    this.scene.add(this.airport.group);
    this.obstacles.push(...this.airport.obstacles);
    this.interactables.push({
      id: 'alborz_airport_hangar',
      kind: 'garage',
      title: 'برج مراقبت و آشیانه فرودگاه قزوین',
      subtitle: 'سوخت‌گیری، تعمیر ناوگان هوایی و مدیریت پروازها',
      actionLabel: 'مدیریت ناوگان و سوخت‌گیری',
      x: AIRPORT_POS.x + 24,
      y: terrainHeightAt(AIRPORT_POS.x + 24, AIRPORT_POS.z - 16) + 1.4,
      z: AIRPORT_POS.z - 16,
      maxDist: 9.0,
    });

    // Flyable Exploration Airplane (IKIU-Sky) parked on Runway Apron
    this.airplane = createExplorationAirplane();
    this.airplaneState.y = terrainHeightAt(this.airplaneState.x, this.airplaneState.z);
    this.airplane.group.position.set(this.airplaneState.x, this.airplaneState.y, this.airplaneState.z);
    this.airplane.group.rotation.order = 'YXZ';
    this.airplane.group.rotation.set(0, this.airplaneState.yaw, 0);
    this.pilotPlaneSeat.position.set(0, 1.38, 0.72);
    this.pilotPlaneSeat.scale.setScalar(0.55);
    this.airplane.group.add(this.pilotPlaneSeat);
    this.scene.add(this.airplane.group);

    // Flyable Tactical Helicopter (Alborz H-2) parked on Base Camp Helipad
    this.helicopter = createUtilityHelicopter();
    this.helicopterState.y = terrainHeightAt(this.helicopterState.x, this.helicopterState.z);
    this.helicopter.group.position.set(this.helicopterState.x, this.helicopterState.y, this.helicopterState.z);
    this.helicopter.group.rotation.order = 'YXZ';
    this.helicopter.group.rotation.set(0, this.helicopterState.yaw, 0);
    this.pilotHeliSeat.position.set(0, 0.78, 0.85);
    this.pilotHeliSeat.scale.setScalar(0.58);
    this.helicopter.group.add(this.pilotHeliSeat);
    this.scene.add(this.helicopter.group);

    // Add faction camp physical obstacles into collision list
    this.obstacles.push(...this.population.getObstacles());

    // Group holding dynamically spawned 3D core drill rigs
    this.scene.add(this.drillRigGroup);

    addFacility(createSolarStation(), -2, 13.5, 0.25, 0.8);
    addFacility(
      createSolarStation(),
      CAMP_FACILITIES.ridgeStation.x,
      CAMP_FACILITIES.ridgeStation.z,
      0.15,
      0.85,
      {
        id: CAMP_FACILITIES.ridgeStation.id,
        kind: 'station',
        title: 'ایستگاه هواشناسی و GPS خط‌الراس',
        subtitle: 'پایگاه پایش زون گسلی شمال',
        actionLabel: 'ثبت داده‌های ایستگاه',
        maxDist: 5.2,
      }
    );

    addFacility(
      createMineAdit(this.textures),
      CAMP_FACILITIES.adit.x,
      CAMP_FACILITIES.adit.z,
      -0.6,
      2.2,
      {
        id: CAMP_FACILITIES.adit.id,
        kind: 'underground_portal',
        title: 'دهانه تونل معدن زیرزمینی',
        subtitle: 'ورود واقعی به گالری زیرزمینی معدن تاریخی',
        actionLabel: 'ورود به معدن زیرزمینی',
        maxDist: 7.5,
      }
    );

    // Hearth & subtle camp warmth
    const fireX = -4.2;
    const fireZ = 22.8;
    const fireY = terrainHeightAt(fireX, fireZ);
    const hearth = new THREE.Group();
    hearth.position.set(fireX, fireY, fireZ);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x5c5b56,
      normalMap: this.textures.rockNormal,
      roughness: 0.94,
    });
    for (let i = 0; i < 8; i++) {
      const st = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 0), ringMat);
      const a = (i / 8) * Math.PI * 2;
      st.position.set(Math.cos(a) * 0.72, 0.12, Math.sin(a) * 0.72);
      hearth.add(st);
    }
    const embers = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.52, 0.12, 10),
      new THREE.MeshStandardMaterial({ color: 0x2b1d14, emissive: 0xd85a1c, emissiveIntensity: 0.85 })
    );
    embers.position.y = 0.06;
    hearth.add(embers);
    const fireLight = new THREE.PointLight(0xff9c4a, 4.5, 16, 2);
    fireLight.position.y = 0.9;
    hearth.add(fireLight);
    this.scene.add(hearth);

    // Official 3D Animated IKIU University Flags
    FLAG_PLACEMENTS.forEach((fp, idx) => {
      const y = terrainHeightAt(fp.x, fp.z);
      const flag = createIKIUFlag(this.textures, fp.scale, idx * 1.7);
      flag.group.position.set(fp.x, y, fp.z);
      flag.group.rotation.set(0, fp.rotationY, 0);
      this.scene.add(flag.group);
      this.flags.push(flag);
      this.obstacles.push({ x: fp.x, z: fp.z, r: 0.65 });
      this.interactables.push({
        id: fp.id,
        kind: 'flag',
        title: `پرچم رسمی IKIU — ${fp.label}`,
        subtitle: 'انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)',
        actionLabel: 'بررسی پرچم رسمی',
        x: fp.x,
        y: y + 1.6,
        z: fp.z,
        maxDist: 5.5,
      });
    });

    // Giant Pole-Less Mountainside Banners visible from both Base Camp and the sky!
    this.scene.add(createMountainBanner(this.textures, -80, -80, 54, 36, 0, 21, 0.9));
    this.scene.add(createMountainBanner(this.textures, -70, -195, 74, 48, 0, 21, 1.05));

    // Geological Outcrops (upgraded fractured bedrock formations)
    for (const oc of OUTCROPS) {
      if (oc.region === 'underground') continue;
      const y = terrainHeightAt(oc.x, oc.z);
      const mesh = createOutcropMesh(oc, this.textures);
      mesh.position.set(oc.x, y - 0.18, oc.z);
      this.scene.add(mesh);
      this.obstacles.push({ x: oc.x, z: oc.z, r: Math.max(1.1, oc.radius * 0.56) });
      this.interactables.push({
        id: oc.id,
        kind: 'outcrop',
        title: `${oc.code} · ${oc.name}`,
        subtitle: `${oc.rockName} (${oc.lithology})`,
        actionLabel: 'بررسی و نمونه‌برداری',
        x: oc.x,
        y: y + oc.height * 0.45,
        z: oc.z,
        maxDist: oc.radius + 4.4,
        outcropId: oc.id,
      });
    }

    // Naturally Embedded Mineral Crystal Clusters (22 authentic minerals!)
    for (const min of MINERALS) {
      const y = terrainHeightAt(min.x, min.z);
      const cluster = createMineralCluster(min, this.textures);
      cluster.position.set(min.x, y - 0.06, min.z);
      this.scene.add(cluster);
      this.mineralMeshes.set(min.id, cluster);
      this.interactables.push({
        id: `min_node_${min.id}`,
        kind: 'mineral',
        title: `کانی طبیعی: ${min.name}`,
        subtitle: `${min.group} · سختی موس ${min.hardnessMohs} · ${min.formula}`,
        actionLabel: 'بررسی و برداشت کانی',
        x: min.x,
        y: y + 0.5,
        z: min.z,
        maxDist: 4.8,
        mineralId: min.id,
      });
    }

    // Volcanic fumarole steam wisps
    const steamMat = new THREE.MeshBasicMaterial({
      color: 0xe6e4dc,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const steamGeo = new THREE.SphereGeometry(0.65, 8, 6);
    const sx = 22;
    const sz = -68;
    const sy = terrainHeightAt(sx, sz) + 1.4;
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(steamGeo, steamMat);
      this.scene.add(m);
      this.steamParticles.push({
        mesh: m,
        baseX: sx + (Math.random() - 0.5) * 3.8,
        baseY: sy,
        baseZ: sz + (Math.random() - 0.5) * 3.8,
        phase: Math.random() * 10,
      });
    }

    // Populate spatial hashes for O(1) collision & interaction proximity queries
    this.obstacleHash.clear();
    this.obstacleHash.insertMany(this.obstacles);
    this.interactableHash.clear();
    this.interactableHash.insertMany(this.interactables);

    // Per-chunk vegetation & boulders are dynamically streamed by WorldChunkStreamer.
  }

  private setupTools(): void {
    const base = createFirstPersonTools(this.textures);
    const extra = createExtraFirstPersonTools();
    this.tools = { ...base, ...extra };
    (Object.keys(this.tools) as ToolId[]).forEach((k) => {
      this.toolPivot.add(this.tools[k]);
      this.tools[k].visible = k === this.activeTool;
    });
    this.toolPivot.visible = false;
  }

  private setupWeapons(): void {
    this.weaponsMap = createFirstPersonWeapons();
    (Object.keys(this.weaponsMap) as WeaponId[]).forEach((wid) => {
      const rig = this.weaponsMap[wid];
      this.weaponPivot.add(rig.group);
      rig.group.visible = wid === this.activeWeapon;
    });
    this.weaponPivot.visible = false;
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    const dom = this.renderer.domElement;
    dom.addEventListener('mousedown', this.handleMouseDown);
    dom.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private handleContextRestored = (): void => {
    if (this.disposed) return;
    if (!this.isSoftwareGl) {
      const dpr = this.settings.graphicsQuality === 'high' ? Math.min(window.devicePixelRatio, 1.1) : 1.0;
      this.renderer.setPixelRatio(dpr);
    }
    this.renderer.shadowMap.needsUpdate = true;
    this.callbacks.onActionResult('زمینه گرافیکی مرورگر بازیابی شد', 'info');
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.keys.add(e.code);

    if (this.mode === 'playing') {
      if (e.code === 'KeyE') {
        this.triggerPrimaryInteract();
      } else if (e.code === 'KeyF' && this.controlMode !== 'foot') {
        this.exitVehicle();
      } else if (
        e.code === 'KeyV' &&
        (this.controlMode === 'truck' ||
          this.controlMode === 'boat' ||
          this.controlMode === 'airplane' ||
          this.controlMode === 'helicopter')
      ) {
        this.toggleVehicleEngine();
      } else if (e.code === 'KeyX' && this.controlMode === 'foot') {
        this.toggleCombatMode();
      } else if (e.code === 'KeyZ' && this.controlMode === 'foot') {
        this.cycleWeapon();
      } else if (e.code === 'KeyR' && this.controlMode === 'foot' && this.combatMode) {
        this.reloadActiveWeapon();
      } else if (e.code === 'KeyB' && (this.controlMode === 'truck' || this.controlMode === 'boat')) {
        this.playVehicleHorn();
      } else if (e.code === 'KeyH') {
        this.resetCameraOrientation();
      } else if (e.code === 'KeyC' && this.controlMode === 'foot') {
        this.crouching = !this.crouching;
      } else if (e.code === 'Space' && this.controlMode === 'foot' && this.grounded) {
        this.vy = 6.2;
        this.grounded = false;
        this.audio.unlock();
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (this.mode !== 'playing') return;
    this.audio.unlock();

    if (e.button === 2) {
      if (
        (this.controlMode === 'foot' && this.combatMode) ||
        (this.controlMode !== 'foot' && this.controlMode !== 'drone')
      ) {
        this.isAiming = true;
      }
      return;
    }

    if (e.button === 0) {
      if (this.controlMode === 'foot' && this.combatMode) {
        this.isFiringHeld = true;
        this.fireActiveWeapon();
      } else if (this.controlMode !== 'foot' && this.controlMode !== 'drone') {
        this.isFiringHeld = true;
        this.fireVehicleWeapon();
      } else if (this.controlMode === 'foot' && !this.combatMode && this.activeTool === 'hammer') {
        this.triggerPrimaryInteract();
      }
      if (document.pointerLockElement === this.renderer.domElement) {
        return;
      }
      this.isDraggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      try {
        const res = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch {
        // Ignore pointer lock rejection inside iframe
      }
    }
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (this.mode !== 'playing') return;
    const inControlledVehicle = this.controlMode !== 'foot' && this.controlMode !== 'drone';
    const adsScale =
      this.controlMode === 'foot' && this.combatMode && (this.isAiming || this.mobileAiming) ? 0.58 : 1.0;
    const sens = 0.0022 * this.settings.mouseSensitivity * adsScale;
    const inv = this.settings.invertY ? -1 : 1;

    if (document.pointerLockElement === this.renderer.domElement) {
      const mx = THREE.MathUtils.clamp(e.movementX, -140, 140);
      const my = THREE.MathUtils.clamp(e.movementY, -140, 140);
      if (inControlledVehicle) {
        this.applyVehicleDragSteering(mx, my, 1.0);
      } else {
        this.yaw -= mx * sens;
        this.pitch = THREE.MathUtils.clamp(this.pitch - my * sens * inv, -1.25, 1.25);
      }
    } else if (this.isDraggingLook) {
      const dx = THREE.MathUtils.clamp(e.clientX - this.lastPointerX, -140, 140);
      const dy = THREE.MathUtils.clamp(e.clientY - this.lastPointerY, -140, 140);
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (inControlledVehicle) {
        this.applyVehicleDragSteering(dx, dy, 1.15);
      } else {
        this.yaw -= dx * sens * 1.15;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens * 1.15 * inv, -1.25, 1.25);
      }
    }
  };

  private applyVehicleDragSteering(dx: number, dy: number, sensScale: number): void {
    const inv = this.settings.invertY ? -1 : 1;
    const vdy = dy * inv;
    const baseSens = this.settings.mouseSensitivity * sensScale;
    const airYawSens = 0.0034 * baseSens;
    const groundYawSens = 0.0028 * baseSens;
    const pitchSens = 0.0024 * baseSens;

    if (this.controlMode === 'airplane') {
      this.airplaneState.yaw -= dx * airYawSens;
      this.dragBankInput = THREE.MathUtils.clamp(this.dragBankInput - dx * 0.045 * sensScale, -1, 1);
      this.dragClimbInput = THREE.MathUtils.clamp(this.dragClimbInput - vdy * 0.028 * baseSens, -1, 1);
      this.vehicleLookPitchOffset = THREE.MathUtils.clamp(
        this.vehicleLookPitchOffset - vdy * pitchSens,
        -0.34,
        0.34
      );
    } else if (this.controlMode === 'helicopter') {
      this.helicopterState.yaw -= dx * airYawSens;
      this.dragBankInput = THREE.MathUtils.clamp(this.dragBankInput - dx * 0.045 * sensScale, -1, 1);
      this.dragClimbInput = THREE.MathUtils.clamp(this.dragClimbInput - vdy * 0.032 * baseSens, -1, 1);
      this.vehicleLookPitchOffset = THREE.MathUtils.clamp(
        this.vehicleLookPitchOffset - vdy * pitchSens,
        -0.42,
        0.38
      );
    } else if (this.controlMode === 'truck') {
      this.truckState.yaw -= dx * groundYawSens;
      this.dragBankInput = THREE.MathUtils.clamp(this.dragBankInput - dx * 0.04 * sensScale, -1, 1);
      this.vehicleLookPitchOffset = THREE.MathUtils.clamp(
        this.vehicleLookPitchOffset - vdy * pitchSens,
        -0.36,
        0.38
      );
    } else if (this.controlMode === 'boat') {
      this.boatState.yaw -= dx * groundYawSens;
      this.vehicleLookPitchOffset = THREE.MathUtils.clamp(
        this.vehicleLookPitchOffset - vdy * pitchSens,
        -0.34,
        0.36
      );
    }
  }

  private handleMouseUp = (e: MouseEvent): void => {
    if (e.button === 2) {
      this.isAiming = false;
    }
    if (e.button === 0) {
      this.isFiringHeld = false;
    }
    this.isDraggingLook = false;
  };

  // --- Public API ---

  resetCameraOrientation(): void {
    this.pitch = 0;
    this.vehicleLookPitchOffset = 0;
    this.dragClimbInput = 0;
    this.dragBankInput = 0;
    this.applyCameraOrientation(this.yaw, 0);
    this.callbacks.onActionResult('افق دوربین تراز شد', 'info');
  }

  private refreshFirstPersonHands(): void {
    const onFoot = this.mode === 'playing' && this.controlMode === 'foot';
    this.toolPivot.visible = onFoot && !this.combatMode;
    this.weaponPivot.visible = onFoot && this.combatMode;
  }

  setMode(mode: 'menu' | 'playing' | 'paused'): void {
    this.mode = mode;
    this.refreshFirstPersonHands();
    if (mode !== 'playing') {
      this.keys.clear();
      this.isDraggingLook = false;
      this.isAiming = false;
      this.mobileAiming = false;
      this.isFiringHeld = false;
      this.mobileFiringHeld = false;
      this.mobileMoveX = 0;
      this.mobileMoveY = 0;
      this.mobileDroneLift = 0;
      this.mobileFlightLift = 0;
      if (document.pointerLockElement === this.renderer.domElement) {
        try {
          document.exitPointerLock?.();
        } catch {
          // ignore
        }
      }
    } else {
      // Strictly eliminate any residual roll when entering first-person view
      this.applyCameraOrientation(this.yaw, this.pitch);
      this.audio.unlock();
    }
  }

  setTool(tool: ToolId): void {
    this.activeTool = tool;
    if (this.combatMode) {
      this.combatMode = false;
      this.isAiming = false;
      this.mobileAiming = false;
      this.callbacks.onCombatModeChanged?.(false, this.activeWeapon);
    }
    (Object.keys(this.tools) as ToolId[]).forEach((k) => {
      this.tools[k].visible = k === tool;
    });
    this.refreshFirstPersonHands();
    if (tool === 'compass') this.audio.playCompassClick();
  }

  setCombatMode(active: boolean): void {
    if (this.controlMode !== 'foot' && active) return;
    this.combatMode = active;
    if (!active) {
      this.isAiming = false;
      this.mobileAiming = false;
      this.reloadTimer = 0;
    }
    this.refreshFirstPersonHands();
    this.callbacks.onCombatModeChanged?.(this.combatMode, this.activeWeapon);
  }

  toggleCombatMode(): void {
    if (this.controlMode !== 'foot') {
      this.callbacks.onActionResult('در حال هدایت وسیله نقلیه امکان استفاده از سلاح دستی نیست', 'warn');
      return;
    }
    this.setCombatMode(!this.combatMode);
    this.audio.playCompassClick();
    this.callbacks.onActionResult(
      this.combatMode
        ? `آماده‌باش رزمی: ${getWeaponDef(this.activeWeapon).name}`
        : 'بازگشت به ابزارهای زمین‌شناسی',
      'info'
    );
  }

  setActiveWeapon(weaponId: WeaponId): void {
    const item = this.weaponInventory[weaponId];
    if (!item || !item.unlocked) {
      this.callbacks.onActionResult('این سلاح هنوز در فروشگاه باز نشده است', 'warn');
      return;
    }
    this.activeWeapon = weaponId;
    this.reloadTimer = 0;
    (Object.keys(this.weaponsMap) as WeaponId[]).forEach((k) => {
      this.weaponsMap[k].group.visible = k === weaponId;
    });
    if (this.controlMode === 'foot') {
      this.combatMode = true;
    }
    this.refreshFirstPersonHands();
    this.callbacks.onCombatModeChanged?.(this.combatMode, this.activeWeapon);
    this.callbacks.onWeaponStateTick?.(weaponId, item.magAmmo, item.reserveAmmo);
  }

  cycleWeapon(): void {
    const unlocked = WEAPON_CATALOG.filter((w) => this.weaponInventory[w.id]?.unlocked);
    if (unlocked.length <= 1) {
      if (!this.combatMode) this.setCombatMode(true);
      return;
    }
    const idx = unlocked.findIndex((w) => w.id === this.activeWeapon);
    const next = unlocked[(idx + 1) % unlocked.length];
    this.setActiveWeapon(next.id);
    this.audio.playCompassClick();
  }

  syncWeapons(
    weapons: Record<WeaponId, WeaponInventoryItem>,
    activeWeapon?: WeaponId,
    combatMode?: boolean
  ): void {
    (Object.keys(weapons) as WeaponId[]).forEach((wid) => {
      this.weaponInventory[wid] = { ...weapons[wid] };
    });
    if (activeWeapon && this.weaponInventory[activeWeapon]?.unlocked) {
      this.activeWeapon = activeWeapon;
    }
    if (typeof combatMode === 'boolean' && this.controlMode === 'foot') {
      this.combatMode = combatMode;
    }
    (Object.keys(this.weaponsMap) as WeaponId[]).forEach((k) => {
      this.weaponsMap[k].group.visible = k === this.activeWeapon;
    });
    this.refreshFirstPersonHands();
  }

  setScannerTier(tier: number): void {
    this.scannerTier = Math.max(1, tier);
  }

  setMobileAiming(active: boolean): void {
    this.mobileAiming = active;
  }

  setMobileFiring(active: boolean): void {
    this.mobileFiringHeld = active;
    if (active) {
      if (this.controlMode === 'foot') {
        this.fireActiveWeapon();
      } else if (this.controlMode !== 'drone') {
        this.fireVehicleWeapon();
      }
    }
  }

  setMobileFlightLift(dir: number): void {
    this.mobileFlightLift = THREE.MathUtils.clamp(dir, -1, 1);
  }

  reloadActiveWeapon(): void {
    if (this.controlMode !== 'foot' || !this.combatMode) return;
    if (this.reloadTimer > 0) return;
    const item = this.weaponInventory[this.activeWeapon];
    const def = getWeaponDef(this.activeWeapon);
    if (!item || !item.unlocked) return;
    if (item.magAmmo >= def.magSize) return;
    if (item.reserveAmmo <= 0) {
      this.audio.playEmptyClick();
      this.callbacks.onActionResult('مهمات ذخیره تمام شده است — مهمات تهیه کنید', 'warn');
      return;
    }
    this.reloadTimer = def.reloadMs / 1000;
    this.audio.playWeaponReload();
    this.callbacks.onActionResult(`در حال خشاب‌گذاری ${def.name}...`, 'info');
  }

  fireActiveWeapon(): void {
    if (this.mode !== 'playing') return;
    if (this.controlMode !== 'foot') {
      if (this.controlMode !== 'drone') {
        this.fireVehicleWeapon();
      }
      return;
    }
    if (!this.combatMode) {
      this.setCombatMode(true);
    }
    if (this.reloadTimer > 0 || this.fireCooldown > 0) return;
    const item = this.weaponInventory[this.activeWeapon];
    const def = getWeaponDef(this.activeWeapon);
    if (!item || !item.unlocked) return;

    if (item.magAmmo <= 0) {
      this.audio.playEmptyClick();
      if (item.reserveAmmo > 0) {
        this.reloadActiveWeapon();
      } else {
        this.callbacks.onActionResult('خشاب و مهمات خالی است!', 'warn');
      }
      return;
    }

    this.audio.unlock();
    item.magAmmo -= 1;
    this.fireCooldown = def.fireRateMs / 1000;
    this.weaponRecoil = Math.min(
      1.6,
      this.weaponRecoil + (this.activeWeapon === 'rpg' ? 1.3 : this.activeWeapon === 'scattergun' ? 1.05 : 0.44)
    );
    this.boltKick = 1.0;
    this.muzzleFlashTimer = 0.055;
    this.audio.playWeaponShot(this.activeWeapon);

    const rig = this.weaponsMap[this.activeWeapon];
    rig.muzzleFlash.visible = true;
    rig.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
    const muzzleWorld = new THREE.Vector3();
    rig.muzzleFlash.getWorldPosition(muzzleWorld);

    this.camera.getWorldDirection(_forward);
    const aiming = this.isAiming || this.mobileAiming;
    const spreadRad = def.spreadRad * (aiming ? 0.25 : 1.0);

    // Snappy Call-of-Duty camera kick (smaller when ADS)
    const pitchKick =
      this.activeWeapon === 'rpg'
        ? aiming ? 0.024 : 0.036
        : this.activeWeapon === 'scattergun'
          ? aiming ? 0.018 : 0.032
          : this.activeWeapon === 'carbine' || this.activeWeapon === 'pulse'
            ? aiming ? 0.0065 : 0.012
            : aiming ? 0.005 : 0.009;
    this.pitch = THREE.MathUtils.clamp(this.pitch + pitchKick, -1.25, 1.25);
    this.yaw += (Math.random() - 0.5) * (aiming ? 0.004 : 0.009);

    if (this.activeWeapon === 'rpg') {
      // Launch physical flying RPG-7 PG-7V warhead!
      if (rig.boltGroup) rig.boltGroup.visible = false;
      const rocket = createRpgRocketMesh();
      const startPos = muzzleWorld.clone().addScaledVector(_forward, 0.35);
      rocket.position.copy(startPos);
      rocket.lookAt(startPos.clone().add(_forward));
      this.scene.add(rocket);
      this.activeRockets.push({
        mesh: rocket,
        dir: _forward.clone().normalize(),
        speed: 64,
        traveled: 0,
        maxRange: def.rangeM,
      });
    } else {
      // Eject spinning brass shell casing from receiver port
      if (rig.ejectionLocalPos) {
        this.spawnShellCasing(rig.group, rig.ejectionLocalPos);
      }

      let anyHit = false;
      let anyKill = false;

      for (let p = 0; p < def.pellets; p++) {
        const rayDir = _forward.clone();
        rayDir.x += (Math.random() - 0.5) * spreadRad;
        rayDir.y += (Math.random() - 0.5) * spreadRad;
        rayDir.z += (Math.random() - 0.5) * spreadRad;
        rayDir.normalize();

        const res = this.population.damageHostileRay(this.camera.position, rayDir, def.rangeM, def.damage);
        let endPt: THREE.Vector3;
        if (res.hit && res.hitPoint) {
          endPt = res.hitPoint;
          anyHit = true;

          if (res.barrelDetonatedAt) {
            anyKill = true;
            this.detonateExplosionAt(res.barrelDetonatedAt, 8.2, 260);
          } else if (res.armoredDeflect) {
            const nowMs = performance.now();
            if (nowMs - this.lastArmoredToastAt > 2400) {
              this.lastArmoredToastAt = nowMs;
              this.callbacks.onActionResult(
                'پوست زرهی دایناسور! گلوله عادی اثر کمی دارد — با آرپی‌جی-۷ [Z] شلیک کنید',
                'warn'
              );
            }
          } else if (res.killed) {
            anyKill = true;
            this.callbacks.onEnemyDefeated?.(
              res.npcId ?? '',
              res.npcName ?? 'نگهبان مسلح',
              res.factionId ?? 'red_talon',
              res.rewardCredits ?? 260,
              res.rewardAmmo ?? 12,
              {
                isCivilian: res.isCivilian,
                isDinosaur: res.isDinosaur,
                era: res.dinosaurEra,
              }
            );
          }
        } else {
          endPt = this.camera.position.clone().addScaledVector(rayDir, Math.min(def.rangeM, 85));
        }

        this.spawnPlayerTracer(muzzleWorld, endPt, new THREE.Color(def.tracerHex).getHex());
      }

      if (anyHit) {
        this.audio.playHitMarker(anyKill);
        this.callbacks.onHitMarker?.(anyKill);
      }
    }

    // Gunfire noise alerts nearby rival faction camps ONLY (never global map aggro)
    if (!this.inUndergroundMine) {
      this.population.alertFromGunshot(this.px, this.pz, this.activeWeapon === 'rpg' ? 95 : 65);
    }

    this.callbacks.onWeaponStateTick?.(this.activeWeapon, item.magAmmo, item.reserveAmmo);
  }

  private traceEnvironmentHit(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number
  ): { dist: number; kind: 'none' | 'terrain' | 'water'; point: THREE.Vector3 } {
    const step = 6.5;
    const p = _vStep;
    for (let t = step; t <= maxDist; t += step) {
      p.copy(origin).addScaledVector(dir, t);
      const groundY = this.inUndergroundMine ? -80 : terrainHeightAt(p.x, p.z);
      const hitWater = !this.inUndergroundMine && p.y <= WATER_LEVEL && groundY < WATER_LEVEL - 0.15;
      const hitGround = p.y <= groundY + 0.08;
      if (hitWater || hitGround) {
        // Binary refine impact point between (t - step) and t for crisp surface placement
        let lo = Math.max(0.5, t - step);
        let hi = t;
        for (let iter = 0; iter < 4; iter++) {
          const mid = (lo + hi) * 0.5;
          p.copy(origin).addScaledVector(dir, mid);
          const gy = this.inUndergroundMine ? -80 : terrainHeightAt(p.x, p.z);
          const surfY = !this.inUndergroundMine && gy < WATER_LEVEL - 0.15 ? WATER_LEVEL : gy + 0.08;
          if (p.y <= surfY) hi = mid;
          else lo = mid;
        }
        p.copy(origin).addScaledVector(dir, hi);
        const gyFinal = this.inUndergroundMine ? -80 : terrainHeightAt(p.x, p.z);
        const kind = !this.inUndergroundMine && gyFinal < WATER_LEVEL - 0.15 ? 'water' : 'terrain';
        if (kind === 'water') p.y = WATER_LEVEL + 0.04;
        else p.y = gyFinal + 0.08;
        return { dist: hi, kind, point: p };
      }
    }
    return { dist: maxDist, kind: 'none', point: origin.clone().addScaledVector(dir, maxDist) };
  }

  private spawnImpactEffect(pos: THREE.Vector3, kind: 'terrain' | 'water' | 'metal'): void {
    const count = kind === 'water' ? 4 : kind === 'metal' ? 4 : 3;
    for (let i = 0; i < count; i++) {
      const color =
        kind === 'water'
          ? 0xe8f9ff
          : kind === 'metal'
            ? i % 2 === 0
              ? 0xffcf5a
              : 0xff7b24
            : i === 0
              ? 0xffb347
              : 0xc2b298;
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: kind === 'metal' ? 0.95 : 0.78,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sharedImpactGeo, mat);
      mesh.position.copy(pos);
      const scaleInit = kind === 'water' ? 0.75 + Math.random() * 0.65 : kind === 'metal' ? 0.45 : 0.8 + Math.random() * 0.7;
      mesh.scale.setScalar(scaleInit);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * (kind === 'metal' ? 7.5 : 3.2),
        (kind === 'water' ? 3.8 : 2.2) + Math.random() * 3.6,
        (Math.random() - 0.5) * (kind === 'metal' ? 7.5 : 3.2)
      );
      this.scene.add(mesh);
      const life = kind === 'water' ? 0.38 : kind === 'metal' ? 0.22 : 0.42;
      this.impactPuffs.push({
        mesh,
        vel,
        life,
        maxLife: life,
        growRate: kind === 'terrain' ? 4.2 : kind === 'water' ? 2.6 : -0.8,
      });
    }

    if (kind === 'water') {
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.sharedSplashRingGeo, ringMat);
      ring.position.set(pos.x, WATER_LEVEL + 0.08, pos.z);
      ring.scale.setScalar(0.6);
      this.scene.add(ring);
      this.splashRings.push({ mesh: ring, life: 0.52, maxLife: 0.52 });
    }
  }

  private spawnHeavyTracer(from: THREE.Vector3, to: THREE.Vector3, colorHex: number, thickness = 1.0): void {
    const len = from.distanceTo(to);
    if (len < 0.35) return;
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.94, depthWrite: false });
    const mesh = new THREE.Mesh(this.sharedHeavyTracerGeo, mat);
    mesh.scale.set(thickness, thickness, len);
    mesh.position.copy(from).lerp(to, 0.5);
    mesh.lookAt(to);
    this.scene.add(mesh);
    this.playerTracers.push({ mesh, life: 0.072 });
  }

  private fireVehicleWeapon(): void {
    if (this.mode !== 'playing' || this.controlMode === 'foot' || this.controlMode === 'drone') return;
    if (this.fireCooldown > 0) return;

    this.audio.unlock();
    const aiming = this.isAiming || this.mobileAiming;
    const spread = aiming ? 0.004 : 0.014;
    const maxRange = 165;

    let activeRig = this.truck.turret;
    let vehicleObj: THREE.Object3D = this.truck.group;
    let audioKind: 'truck_mg' | 'boat_mg' | 'heli_cannon' | 'plane_cannon' = 'truck_mg';
    let damage = 28;
    let tracerColor = 0xffcf40;
    let tracerThick = 1.05;
    let ejectCasings = true;
    let skipCamDist = 9.2;

    if (this.controlMode === 'truck') {
      this.fireCooldown = 0.088;
      activeRig = this.truck.turret;
      vehicleObj = this.truck.group;
      audioKind = 'truck_mg';
      damage = 28;
      skipCamDist = aiming ? 6.8 : 9.4;
    } else if (this.controlMode === 'boat') {
      this.fireCooldown = 0.088;
      activeRig = this.boat.turret;
      vehicleObj = this.boat.group;
      audioKind = 'boat_mg';
      damage = 28;
      skipCamDist = aiming ? 6.2 : 8.8;
    } else if (this.controlMode === 'helicopter') {
      this.fireCooldown = 0.074;
      activeRig = this.helicopter.turret;
      vehicleObj = this.helicopter.group;
      audioKind = 'heli_cannon';
      damage = 30;
      tracerColor = 0xffb833;
      tracerThick = 1.25;
      skipCamDist = aiming ? 10.6 : 14.2;
    } else if (this.controlMode === 'airplane') {
      this.fireCooldown = 0.064;
      this.planeGunToggle = !this.planeGunToggle;
      activeRig = this.planeGunToggle ? this.airplane.leftGun : this.airplane.rightGun;
      vehicleObj = this.airplane.group;
      audioKind = 'plane_cannon';
      damage = 34;
      tracerColor = 0xff9f2e;
      tracerThick = 1.45;
      ejectCasings = false;
      skipCamDist = 16.0;
    }

    this.camera.updateMatrixWorld();
    vehicleObj.updateMatrixWorld(true);
    const muzzlePos = _vMu;
    activeRig.muzzlePoint.getWorldPosition(muzzlePos);

    // Compute forward unit vector of the vehicle itself
    const vehicleFwd = _vFwd.set(0, 0, 1);
    vehicleObj.getWorldQuaternion(_qTmp);
    vehicleFwd.applyQuaternion(_qTmp).normalize();

    const bulletDir = _vDir;
    if (this.controlMode === 'airplane') {
      // Fixed-wing twin under-wing autocannons converge cleanly 95m dead ahead of the aircraft nose
      this.airplane.group.getWorldPosition(_vConv);
      _vConv.y += 1.65;
      _vConv.addScaledVector(vehicleFwd, 95);
      bulletDir.subVectors(_vConv, muzzlePos).normalize();
    } else {
      // Turret weapons aim at the crosshair point projected STRICTLY past the vehicle so shots NEVER pass through self
      this.camera.getWorldDirection(_vCam);
      _vAimStart.copy(this.camera.position).addScaledVector(_vCam, skipCamDist);
      const envAhead = this.traceEnvironmentHit(_vAimStart, _vCam, maxRange);
      _vAimTarget.copy(_vAimStart).addScaledVector(_vCam, envAhead.dist);
      bulletDir.subVectors(_vAimTarget, muzzlePos);
      if (bulletDir.lengthSq() < 1 || bulletDir.dot(vehicleFwd) < 0.15) {
        bulletDir.copy(vehicleFwd);
      } else {
        bulletDir.normalize();
      }
      // Gently turn turret barrel toward target within physical forward arc
      _qInv.copy(_qTmp).invert();
      _vLoc.copy(bulletDir).applyQuaternion(_qInv);
      const targetLocalYaw = THREE.MathUtils.clamp(Math.atan2(_vLoc.x, _vLoc.z), -0.52, 0.52);
      const targetLocalPitch = THREE.MathUtils.clamp(-Math.asin(THREE.MathUtils.clamp(_vLoc.y, -0.5, 0.5)), -0.35, 0.35);
      activeRig.group.rotation.y = targetLocalYaw;
      activeRig.barrelGroup.rotation.x = targetLocalPitch;
    }

    // Apply realistic ballistic dispersion
    bulletDir.x += (Math.random() - 0.5) * spread;
    bulletDir.y += (Math.random() - 0.5) * spread;
    bulletDir.z += (Math.random() - 0.5) * spread;
    bulletDir.normalize();

    // First test terrain/mountain/water occlusion from TRUE muzzle position
    const envHit = this.traceEnvironmentHit(muzzlePos, bulletDir, maxRange);
    // Test hostile entities ONLY up to the terrain/water hit distance (never shoot through mountains!)
    const res = this.population.damageHostileRay(muzzlePos, bulletDir, envHit.dist, damage);

    const endPt = res.hit && res.hitPoint ? res.hitPoint : envHit.point;

    // Trigger muzzle flash, barrel recoil, casing ejection, camera punch, audio & tracer
    this.vehicleMuzzleFlashTimer = 0.048;
    this.vehicleRecoil = 1.0;
    this.vehicleShake = Math.min(1.2, this.vehicleShake + (this.controlMode === 'airplane' ? 0.42 : 0.28));
    activeRig.muzzleFlash.visible = true;
    activeRig.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
    activeRig.muzzleFlash.scale.setScalar((this.controlMode === 'airplane' ? 1.3 : 1.0) * (0.85 + Math.random() * 0.4));
    this.audio.playVehicleWeaponShot(audioKind);

    if (ejectCasings) {
      this.spawnShellCasing(activeRig.barrelGroup, new THREE.Vector3(0.14, 0.04, 0.04));
    }

    this.spawnHeavyTracer(muzzlePos, endPt, tracerColor, tracerThick);

    if (res.hit && res.hitPoint) {
      this.spawnImpactEffect(res.hitPoint, 'metal');
      let killed = false;
      if (res.barrelDetonatedAt) {
        killed = true;
        this.detonateExplosionAt(res.barrelDetonatedAt, 8.2, 260);
      } else if (res.killed) {
        killed = true;
        this.callbacks.onEnemyDefeated?.(
          res.npcId ?? '',
          res.npcName ?? 'نگهبان مسلح',
          res.factionId ?? 'red_talon',
          res.rewardCredits ?? 260,
          res.rewardAmmo ?? 12,
          {
            isCivilian: res.isCivilian,
            isDinosaur: res.isDinosaur,
            era: res.dinosaurEra,
          }
        );
      }
      this.audio.playHitMarker(killed);
      this.callbacks.onHitMarker?.(killed);
    } else if (envHit.kind === 'terrain' || envHit.kind === 'water') {
      this.spawnImpactEffect(envHit.point, envHit.kind);
    }

    if (!this.inUndergroundMine) {
      this.population.alertFromGunshot(this.px, this.pz, this.controlMode === 'airplane' ? 110 : 85);
    }
  }

  private detonateExplosionAt(pos: THREE.Vector3, radiusM: number, maxDamage: number): void {
    this.audio.playExplosion();
    const fireMat = new THREE.MeshBasicMaterial({ color: 0xff7b24, transparent: true, opacity: 0.92 });
    const sphere = new THREE.Mesh(this.sharedExplosionGeo, fireMat);
    sphere.position.copy(pos);
    sphere.scale.setScalar(0.6);

    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.95 });
    const ring = new THREE.Mesh(this.sharedExplosionRingGeo, ringMat);
    ring.position.copy(pos);
    ring.scale.setScalar(0.8);

    this.scene.add(sphere, ring);
    this.activeExplosions.push({ mesh: sphere, ring, life: 0.55, maxLife: 0.55 });

    // Micro camera shake proportional to distance from explosion
    const camDist = this.camera.position.distanceTo(pos);
    if (camDist < 55) {
      const shakePower = Math.max(0.25, 1 - camDist / 55) * 1.15;
      this.vehicleShake = Math.min(1.4, this.vehicleShake + shakePower);
    }

    // Destroy enemy camp structures, boulders, trees & shrubs inside blast radius!
    const propRes = this.population.destroyPropsInBlast(pos, radiusM);
    const envRes = this.chunkStreamer?.destroyInBlast(pos.x, pos.y, pos.z, radiusM) ?? { count: 0, debris: [] };
    const totalDestroyed = propRes.count + envRes.count;

    // Spawn flying rock/wood debris chunks at blast center & destroyed targets
    const debrisOrigins = [pos, ...propRes.debris.slice(0, 4), ...envRes.debris.slice(0, 4)];
    for (let oIdx = 0; oIdx < debrisOrigins.length; oIdx++) {
      const orig = debrisOrigins[oIdx];
      const puffs = oIdx === 0 ? 10 : 3;
      for (let i = 0; i < puffs; i++) {
        const m = new THREE.Mesh(this.sharedChipGeo, this.sharedChipMat);
        m.position.set(orig.x, orig.y + 0.3, orig.z);
        m.scale.setScalar(1.4 + Math.random() * 1.8);
        this.scene.add(m);
        this.chipParticles.push({
          mesh: m,
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 14,
            4.5 + Math.random() * 9.5,
            (Math.random() - 0.5) * 14
          ),
          life: 0.65 + Math.random() * 0.55,
        });
      }
    }

    const summary = this.population.damageBlastSphere(pos, radiusM, maxDamage);
    if (summary.hitCount > 0 || totalDestroyed > 0) {
      const anyKilled = summary.killedEntities.length > 0 || totalDestroyed > 0;
      this.audio.playHitMarker(anyKilled);
      this.callbacks.onHitMarker?.(anyKilled);
    }

    if (totalDestroyed > 0 && summary.killedEntities.length === 0) {
      this.callbacks.onActionResult(`انفجار مهیب! ${totalDestroyed} سازه / مانع نابود شد`, 'success');
    }

    for (const k of summary.killedEntities) {
      this.callbacks.onEnemyDefeated?.(
        k.id,
        k.name,
        k.factionId,
        k.rewardCredits,
        k.rewardAmmo,
        {
          isCivilian: k.isCivilian,
          isDinosaur: k.isDinosaur,
          era: k.era,
          plunderCampId: k.plunderCampId,
        }
      );
      if (k.isDinosaur) {
        this.callbacks.onActionResult(
          `${k.name} (${k.era ?? ''}) نابود شد و به استخوان فسیل تبدیل گردید! نزدیک شوید و با [E] بردارید`,
          'success'
        );
      }
    }
  }

  /**
   * Computes exact 4-wheel terrain contact heights (FL, FR, RL, RR) so the 4x4 chassis tilts naturally
   * on hills and side-slopes and ZERO tires ever sink underground.
   */
  private alignTruckToTerrain(
    x: number,
    z: number,
    yaw: number,
    bounce = 0,
    snap = false,
    dt = 0.016
  ): number {
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    const waterFloor = (this.atmosphere ? this.atmosphere.getWaterLevel() : WATER_LEVEL) - 0.55;
    const sampleH = (lx: number, lz: number) => {
      const wx = x + lx * cosY + lz * sinY;
      const wz = z - lx * sinY + lz * cosY;
      return Math.max(terrainHeightAt(wx, wz), waterFloor);
    };
    const hFL = sampleH(-0.98, 1.38);
    const hFR = sampleH(0.98, 1.38);
    const hRL = sampleH(-0.98, -1.32);
    const hRR = sampleH(0.98, -1.32);
    const hC = Math.max(terrainHeightAt(x, z), waterFloor);

    const frontAvg = (hFL + hFR) * 0.5;
    const rearAvg = (hRL + hRR) * 0.5;
    const leftAvg = (hFL + hRL) * 0.5;
    const rightAvg = (hFR + hRR) * 0.5;

    const targetPitch = THREE.MathUtils.clamp(-Math.atan2(frontAvg - rearAvg, 2.7), -0.55, 0.55);
    const targetRoll = THREE.MathUtils.clamp(Math.atan2(rightAvg - leftAvg, 1.96), -0.5, 0.5);

    if (snap) {
      this.truckPitchSmooth = targetPitch;
      this.truckRollSmooth = targetRoll;
    } else {
      this.truckPitchSmooth = THREE.MathUtils.damp(this.truckPitchSmooth, targetPitch, 12, dt);
      this.truckRollSmooth = THREE.MathUtils.damp(this.truckRollSmooth, targetRoll, 12, dt);
    }

    const sP = Math.sin(this.truckPitchSmooth);
    const sR = Math.sin(this.truckRollSmooth);
    // Guarantee every single wheel bottom AND chassis center stay strictly above terrain!
    const reqY = Math.max(
      hFL - (-1.38 * sP - 0.98 * sR),
      hFR - (-1.38 * sP + 0.98 * sR),
      hRL - (1.32 * sP - 0.98 * sR),
      hRR - (1.32 * sP + 0.98 * sR),
      hC
    ) + 0.04;

    this.truck.group.position.set(x, reqY, z);
    this.truck.group.rotation.order = 'YXZ';
    this.truck.group.rotation.set(this.truckPitchSmooth + bounce, yaw, this.truckRollSmooth);
    return reqY;
  }

  collectDinoFossil(fossilId: string): void {
    this.population.markFossilCollected(fossilId);
  }

  private spawnShellCasing(weaponGroup: THREE.Group, localPort: THREE.Vector3): void {
    const worldPort = localPort.clone();
    weaponGroup.localToWorld(worldPort);
    const mesh = new THREE.Mesh(this.sharedShellGeo, this.sharedShellMat);
    mesh.position.copy(worldPort);
    this.scene.add(mesh);
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const vel = _right
      .clone()
      .multiplyScalar(1.8 + Math.random() * 0.9)
      .add(new THREE.Vector3(0, 1.45 + Math.random() * 0.6, 0));
    this.shellCasings.push({ mesh, vel, life: 0.6 });
  }

  private spawnPlayerTracer(from: THREE.Vector3, to: THREE.Vector3, colorHex: number): void {
    const len = from.distanceTo(to);
    if (len < 0.2) return;
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 });
    const mesh = new THREE.Mesh(this.sharedTracerGeo, mat);
    mesh.scale.set(1, 1, len);
    mesh.position.copy(from).lerp(to, 0.5);
    mesh.lookAt(to);
    this.scene.add(mesh);
    this.playerTracers.push({ mesh, life: 0.085 });
  }

  setTimeHours(hours: number): void {
    this.timeHours = ((hours % 24) + 24) % 24;
  }

  setWeather(weather: WorldWeatherState): void {
    this.atmosphere?.setWeather(weather);
  }

  setPlayerCharacterVisual(char: CharacterCustomization): void {
    const clearSeat = (seat: THREE.Group) => {
      while (seat.children.length > 0) {
        seat.remove(seat.children[0]);
      }
    };
    clearSeat(this.driverTruckSeat);
    clearSeat(this.driverBoatSeat);
    clearSeat(this.pilotPlaneSeat);
    clearSeat(this.pilotHeliSeat);
    const makeSeated = () =>
      createHumanRig({
        skinToneHex: char.skinToneHex,
        outfitColorHex: char.outfitColorHex,
        accentColorHex: char.accentColorHex,
        hairStyle: char.hairStyle,
        outfitStyle: char.outfitStyle,
        showBackpack: false,
        showHelmet: char.showHelmet,
      }).root;
    this.driverTruckSeat.add(makeSeated());
    this.driverBoatSeat.add(makeSeated());
    this.pilotPlaneSeat.add(makeSeated());
    this.pilotHeliSeat.add(makeSeated());
  }

  syncClearedDepots(ids: string[]): void {
    this.population?.syncClearedDepots(ids);
  }

  markDepotCleared(depotId: string) {
    return this.population?.markDepotCleared(depotId) ?? null;
  }

  syncCapturedCamps(ids: string[]): void {
    this.population?.syncCapturedCamps(ids);
  }

  isCampCleared(campId: string): boolean {
    return this.population?.isCampCleared(campId) ?? false;
  }

  captureCampFlag(campId: string): boolean {
    return this.population?.captureCampFlag(campId) ?? false;
  }

  getNpcInfo(npcId: string) {
    return this.population?.getNpcById(npcId);
  }

  triggerDefensePulse(rangeM: number, colorHex: string): number {
    if (rangeM <= 0 || this.controlMode !== 'foot' || this.inUndergroundMine) return 0;
    this.camera.getWorldDirection(_forward);
    this.audio.playXRFScan();
    const hits = this.population.fireDefensePulse(
      this.px,
      this.py,
      this.pz,
      _forward.x,
      _forward.z,
      rangeM,
      colorHex,
      (npcId, name) => this.callbacks.onHostileStunned?.(npcId, name)
    );
    return hits;
  }

  registerDynamicObstacle(obstacle: CylinderObstacle): void {
    this.obstacles.push(obstacle);
    this.obstacleHash.insert(obstacle);
  }

  registerDynamicInteractable(node: InteractableNode): void {
    this.interactables.push(node);
    this.interactableHash.insert(node);
  }

  setSettings(settings: GameSettings): void {
    this.settings = { ...settings };
    this.audio.setVolume(settings.masterVolume, settings.muted);
    if (!this.isSoftwareGl) {
      const dpr = settings.graphicsQuality === 'high' ? Math.min(window.devicePixelRatio, 1.05) : 1.0;
      this.renderer.setPixelRatio(dpr);
    }
  }

  setPlayerTransform(x: number, z: number, yaw: number, pitch: number): void {
    this.inUndergroundMine = false;
    if (this.headlamp) this.headlamp.intensity = 0;
    this.px = x;
    this.pz = z;
    this.py = terrainHeightAt(x, z);
    this.yaw = yaw;
    this.pitch = THREE.MathUtils.clamp(pitch, -1.25, 1.25);
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.chunkStreamer?.update(x, z, true);
    this.applyCameraOrientation(this.yaw, this.pitch);
  }

  teleportTo(x: number, z: number, yaw = 0): void {
    if (this.controlMode !== 'foot') {
      this.exitVehicle();
    }
    this.setPlayerTransform(x, z, yaw, -0.04);
    this.audio.playSuccess();
  }

  toggleUndergroundMine(): void {
    if (!this.inUndergroundMine) {
      this.inUndergroundMine = true;
      this.headlamp.intensity = 1.9;
      this.px = 65;
      this.pz = -44;
      this.py = -80;
      this.yaw = 0;
      this.pitch = -0.05;
      this.callbacks.onActionResult('وارد گالری زیرزمینی معدن شدید — چراغ قوه کلاه ایمنی روشن شد', 'info');
    } else {
      this.inUndergroundMine = false;
      this.headlamp.intensity = 0;
      this.px = 63;
      this.pz = -38;
      this.py = terrainHeightAt(this.px, this.pz);
      this.chunkStreamer?.update(this.px, this.pz, true);
      this.callbacks.onActionResult('از معدن زیرزمینی خارج شدید', 'info');
    }
    this.applyCameraOrientation(this.yaw, this.pitch);
  }

  setDiscoveredLocations(ids: string[]): void {
    this.discoveredLocations = new Set(ids);
  }

  spawnDroppedSpecimen(outcropId: string, rockName: string): void {
    const geo = new THREE.DodecahedronGeometry(0.22, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xd4a656,
      emissive: 0x3b2c12,
      roughness: 0.45,
      metalness: 0.35,
    });
    const mesh = new THREE.Mesh(geo, mat);
    this.camera.getWorldDirection(_forward);
    const sx = this.camera.position.x + _forward.x * 1.4;
    const sy = this.camera.position.y - 0.15;
    const sz = this.camera.position.z + _forward.z * 1.4;
    mesh.position.set(sx, sy, sz);
    mesh.castShadow = true;
    this.scene.add(mesh);

    const id = `drop_${Date.now()}_${Math.floor(Math.random() * 999)}`;
    this.droppedSpecimens.push({
      id,
      outcropId,
      mesh,
      vel: new THREE.Vector3(
        _forward.x * -1.1 + (Math.random() - 0.5) * 1.4,
        2.3,
        _forward.z * -1.1 + (Math.random() - 0.5) * 1.4
      ),
      grounded: false,
    });

    const dropNode: InteractableNode = {
      id,
      kind: 'specimen_pickup',
      title: `نمونه جداشده: ${rockName}`,
      subtitle: 'تکه سنگ تازه‌شکسته‌شده آماده برداشت و برچسب‌گذاری',
      actionLabel: 'برداشت نمونه از زمین',
      x: sx,
      y: sy,
      z: sz,
      maxDist: 4.5,
      outcropId,
    };
    this.interactables.push(dropNode);
    this.interactableHash.insert(dropNode);
  }

  removeDroppedSpecimen(id: string): void {
    const idx = this.droppedSpecimens.findIndex((s) => s.id === id);
    if (idx !== -1) {
      this.scene.remove(this.droppedSpecimens[idx].mesh);
      this.droppedSpecimens[idx].mesh.geometry.dispose();
      this.droppedSpecimens.splice(idx, 1);
    }
    const iIdx = this.interactables.findIndex((n) => n.id === id);
    if (iIdx !== -1) {
      this.interactableHash.remove(this.interactables[iIdx]);
      this.interactables.splice(iIdx, 1);
    }
  }

  setMobileInput(moveX: number, moveY: number): void {
    this.mobileMoveX = THREE.MathUtils.clamp(moveX, -1, 1);
    this.mobileMoveY = THREE.MathUtils.clamp(moveY, -1, 1);
  }

  addMobileLook(dx: number, dy: number): void {
    if (this.mode !== 'playing') return;
    // Reject outlier touch spikes & only mutate yaw/pitch (roll stays 0!)
    const cdx = THREE.MathUtils.clamp(dx, -90, 90);
    const cdy = THREE.MathUtils.clamp(dy, -90, 90);
    if (this.controlMode !== 'foot' && this.controlMode !== 'drone') {
      this.applyVehicleDragSteering(cdx, cdy, 1.75);
      return;
    }
    const sens = 0.0046 * this.settings.mouseSensitivity;
    const inv = this.settings.invertY ? -1 : 1;
    this.yaw -= cdx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - cdy * sens * inv, -1.25, 1.25);
  }

  setMobileSprint(active: boolean): void {
    this.mobileSprint = active;
  }

  toggleMobileCrouch(): void {
    this.crouching = !this.crouching;
  }

  setMobileDroneLift(dir: number): void {
    this.mobileDroneLift = THREE.MathUtils.clamp(dir, -1, 1);
  }

  mobileJump(): void {
    if (this.mode === 'playing' && this.controlMode === 'foot' && this.grounded) {
      this.vy = 6.2;
      this.grounded = false;
      this.audio.unlock();
    }
  }

  // --- Vehicle, Boat, Drone, Airplane & Helicopter APIs ---

  enterControlMode(next: ControlMode): void {
    this.controlMode = next;
    this.isAiming = false;
    this.mobileAiming = false;
    this.vehicleLookPitchOffset = 0;
    this.dragClimbInput = 0;
    this.dragBankInput = 0;
    this.activeLadder = null;
    this.refreshFirstPersonHands();
    if (next === 'truck') {
      this.yaw = this.truckState.yaw + Math.PI;
      this.pitch = -0.14;
      this.drone.group.visible = false;
      this.callbacks.onActionResult('سوار بر خودروی ۴×۴ شدید — حرکت: WASD | خروج: [F]', 'success');
    } else if (next === 'boat') {
      this.yaw = this.boatState.yaw + Math.PI;
      this.pitch = -0.14;
      this.drone.group.visible = false;
      this.callbacks.onActionResult('سوار بر قایق پیمایش رودخانه شدید — خروج: [F]', 'success');
    } else if (next === 'airplane') {
      this.yaw = this.airplaneState.yaw + Math.PI;
      this.pitch = -0.15;
      this.drone.group.visible = false;
      this.callbacks.onActionResult('وارد کابین هواپیمای IKIU-Sky شدید — شتاب: W | اوج‌گیری: Space | فرود: S/C | خروج: [F]', 'success');
    } else if (next === 'helicopter') {
      this.yaw = this.helicopterState.yaw + Math.PI;
      this.pitch = -0.16;
      this.drone.group.visible = false;
      this.callbacks.onActionResult('سوار بر بالگرد قزوین H-2 شدید — ارتفاع: Space/C | حرکت: WASD | خروج: [F]', 'success');
    } else if (next === 'drone') {
      this.droneState.x = this.px;
      this.droneState.z = this.pz;
      this.droneState.y = terrainHeightAt(this.px, this.pz) + 14;
      this.droneState.yaw = this.yaw;
      this.drone.group.visible = true;
      this.pitch = -0.45;
      this.callbacks.onActionResult('پهپاد نقشه‌برداری به پرواز درآمد — ارتفاع: Space/C | بازگشت: [F]', 'info');
    } else {
      this.drone.group.visible = false;
    }
    this.callbacks.onModeChanged?.(next);
  }

  playVehicleHorn(): void {
    if (this.controlMode !== 'truck' && this.controlMode !== 'boat') return;
    this.audio.unlock();
    this.audio.playHorn();
    this.callbacks.onActionResult(
      this.controlMode === 'boat' ? 'بوق قایق!' : 'بوق خودرو!',
      'info'
    );
  }

  exitVehicle(): void {
    if (this.controlMode === 'truck') {
      const sideX = Math.cos(this.truckState.yaw) * 2.5;
      const sideZ = -Math.sin(this.truckState.yaw) * 2.5;
      this.px = this.truckState.x + sideX;
      this.pz = this.truckState.z + sideZ;
      this.py = terrainHeightAt(this.px, this.pz);
      this.truckState.speed = 0;
    } else if (this.controlMode === 'boat') {
      if (lakeDistanceFactor(this.boatState.x, this.boatState.z) < 1.18) {
        const angle = Math.atan2(this.boatState.z - 225, this.boatState.x - 245);
        this.px = 245 + Math.cos(angle) * 124;
        this.pz = 225 + Math.sin(angle) * 104;
      } else {
        this.px = riverCenterX(this.boatState.z) - 4.8;
        this.pz = this.boatState.z;
      }
      this.py = Math.max(WATER_LEVEL + 0.4, terrainHeightAt(this.px, this.pz));
      this.boatState.speed = 0;
    } else if (this.controlMode === 'airplane') {
      const groundY = terrainHeightAt(this.airplaneState.x, this.airplaneState.z);
      const agl = this.airplaneState.y - groundY;
      if (agl > 6.5) {
        this.callbacks.onActionResult('ابتدا با کلید C ارتفاع را کم کنید و نزدیک زمین فرود بیایید (ارتفاع < ۶ متر)', 'warn');
        return;
      }
      this.airplaneState.y = groundY;
      this.airplaneState.speed = 0;
      this.airplaneState.throttle = 0;
      this.airplaneState.pitchTilt = 0;
      this.airplaneState.bankRoll = 0;
      this.airplane.group.position.set(this.airplaneState.x, groundY, this.airplaneState.z);
      this.airplane.group.rotation.set(0, this.airplaneState.yaw, 0);
      this.px = this.airplaneState.x + Math.cos(this.airplaneState.yaw) * 4.2;
      this.pz = this.airplaneState.z - Math.sin(this.airplaneState.yaw) * 4.2;
      this.py = terrainHeightAt(this.px, this.pz);
      this.callbacks.onVehicleTick?.('airplane', this.airplaneState.fuel, this.airplaneState.health, this.airplaneState.x, this.airplaneState.z, this.airplaneState.yaw, this.airplaneState.engineOn);
    } else if (this.controlMode === 'helicopter') {
      const groundY = terrainHeightAt(this.helicopterState.x, this.helicopterState.z);
      const agl = this.helicopterState.y - groundY;
      if (agl > 6.0) {
        this.callbacks.onActionResult('ابتدا با کلید C ارتفاع بالگرد را به سطح فرود کاهش دهید (ارتفاع < ۶ متر)', 'warn');
        return;
      }
      this.helicopterState.y = groundY;
      this.helicopterState.forwardSpeed = 0;
      this.helicopterState.pitchTilt = 0;
      this.helicopterState.bankRoll = 0;
      this.helicopter.group.position.set(this.helicopterState.x, groundY, this.helicopterState.z);
      this.helicopter.group.rotation.set(0, this.helicopterState.yaw, 0);
      this.px = this.helicopterState.x + Math.cos(this.helicopterState.yaw) * 3.4;
      this.pz = this.helicopterState.z - Math.sin(this.helicopterState.yaw) * 3.4;
      this.py = terrainHeightAt(this.px, this.pz);
      this.callbacks.onVehicleTick?.('helicopter', this.helicopterState.fuel, this.helicopterState.health, this.helicopterState.x, this.helicopterState.z, this.helicopterState.yaw, this.helicopterState.engineOn);
    } else if (this.controlMode === 'drone') {
      this.drone.group.visible = false;
      this.pitch = -0.04;
    }
    this.controlMode = 'foot';
    this.isAiming = false;
    this.mobileAiming = false;
    this.isFiringHeld = false;
    this.mobileFiringHeld = false;
    this.vehicleLookPitchOffset = 0;
    this.dragClimbInput = 0;
    this.dragBankInput = 0;
    this.refreshFirstPersonHands();
    this.callbacks.onModeChanged?.('foot');
    this.callbacks.onActionResult('بازگشت به حالت پیاده‌روی', 'info');
  }

  toggleVehicleEngine(): void {
    if (this.controlMode === 'truck') {
      if (!this.truckState.engineOn && this.truckState.fuel <= 0.2) {
        this.callbacks.onActionResult('سوخت خودرو تمام شده است — برای روشن کردن موتور سوخت‌گیری کنید', 'warn');
        return;
      }
      this.truckState.engineOn = !this.truckState.engineOn;
      this.audio.playCompassClick();
      this.callbacks.onVehicleTick?.(
        'truck',
        this.truckState.fuel,
        this.truckState.health,
        this.truckState.x,
        this.truckState.z,
        this.truckState.yaw,
        this.truckState.engineOn
      );
      this.callbacks.onActionResult(
        this.truckState.engineOn ? 'موتور خودروی ۴×۴ روشن شد' : 'موتور خودرو خاموش شد',
        'info'
      );
    } else if (this.controlMode === 'boat') {
      if (!this.boatState.engineOn && this.boatState.fuel <= 0.2) {
        this.callbacks.onActionResult('سوخت قایق تمام شده است — ابتدا سوخت‌گیری کنید', 'warn');
        return;
      }
      this.boatState.engineOn = !this.boatState.engineOn;
      this.audio.playCompassClick();
      this.callbacks.onVehicleTick?.(
        'boat',
        this.boatState.fuel,
        this.boatState.health,
        this.boatState.x,
        this.boatState.z,
        this.boatState.yaw,
        this.boatState.engineOn
      );
      this.callbacks.onActionResult(
        this.boatState.engineOn ? 'موتور قایق روشن شد' : 'موتور قایق خاموش شد',
        'info'
      );
    } else if (this.controlMode === 'airplane') {
      if (!this.airplaneState.engineOn && this.airplaneState.fuel <= 0.2) {
        this.callbacks.onActionResult('سوخت هواپیما تمام شده است — در فرودگاه سوخت‌گیری کنید', 'warn');
        return;
      }
      this.airplaneState.engineOn = !this.airplaneState.engineOn;
      this.audio.playCompassClick();
      this.callbacks.onVehicleTick?.(
        'airplane',
        this.airplaneState.fuel,
        this.airplaneState.health,
        this.airplaneState.x,
        this.airplaneState.z,
        this.airplaneState.yaw,
        this.airplaneState.engineOn
      );
      this.callbacks.onActionResult(
        this.airplaneState.engineOn ? 'موتور هواپیما روشن شد' : 'موتور هواپیما خاموش شد',
        'info'
      );
    } else if (this.controlMode === 'helicopter') {
      if (!this.helicopterState.engineOn && this.helicopterState.fuel <= 0.2) {
        this.callbacks.onActionResult('سوخت بالگرد تمام شده است — ابتدا سوخت‌گیری کنید', 'warn');
        return;
      }
      this.helicopterState.engineOn = !this.helicopterState.engineOn;
      this.audio.playCompassClick();
      this.callbacks.onVehicleTick?.(
        'helicopter',
        this.helicopterState.fuel,
        this.helicopterState.health,
        this.helicopterState.x,
        this.helicopterState.z,
        this.helicopterState.yaw,
        this.helicopterState.engineOn
      );
      this.callbacks.onActionResult(
        this.helicopterState.engineOn ? 'توربین بالگرد روشن شد — در حال دور گرفتن روتور' : 'توربین بالگرد خاموش شد',
        'info'
      );
    }
  }

  setFleetState(
    kind: VehicleKind,
    fuelPct: number,
    healthPct: number,
    x?: number,
    z?: number,
    yaw?: number,
    engineOn?: boolean
  ): void {
    if (kind === 'truck') {
      this.truckState.fuel = fuelPct;
      this.truckState.health = healthPct;
      if (typeof yaw === 'number') this.truckState.yaw = yaw;
      if (typeof engineOn === 'boolean') this.truckState.engineOn = engineOn;
      if (typeof x === 'number' && typeof z === 'number') {
        this.truckState.x = x;
        this.truckState.z = z;
      }
      this.alignTruckToTerrain(this.truckState.x, this.truckState.z, this.truckState.yaw, 0, true);
    } else if (kind === 'boat') {
      this.boatState.fuel = fuelPct;
      this.boatState.health = healthPct;
      if (typeof yaw === 'number') this.boatState.yaw = yaw;
      if (typeof engineOn === 'boolean') this.boatState.engineOn = engineOn;
      if (typeof x === 'number' && typeof z === 'number') {
        this.boatState.x = isNavigableWater(x, z) ? x : riverCenterX(z);
        this.boatState.z = z;
        const wl = this.atmosphere ? this.atmosphere.getWaterLevel() : WATER_LEVEL;
        this.boat.group.position.set(this.boatState.x, wl - 0.08, z);
      }
      this.boat.group.rotation.set(0, this.boatState.yaw, 0);
    } else if (kind === 'airplane') {
      this.airplaneState.fuel = fuelPct;
      this.airplaneState.health = healthPct;
      if (typeof yaw === 'number') this.airplaneState.yaw = yaw;
      if (typeof engineOn === 'boolean') this.airplaneState.engineOn = engineOn;
      if (typeof x === 'number' && typeof z === 'number') {
        this.airplaneState.x = x;
        this.airplaneState.z = z;
        this.airplaneState.y = terrainHeightAt(x, z);
        this.airplane.group.position.set(x, this.airplaneState.y, z);
      }
      this.airplane.group.rotation.set(0, this.airplaneState.yaw, 0);
    } else if (kind === 'helicopter') {
      this.helicopterState.fuel = fuelPct;
      this.helicopterState.health = healthPct;
      if (typeof yaw === 'number') this.helicopterState.yaw = yaw;
      if (typeof engineOn === 'boolean') this.helicopterState.engineOn = engineOn;
      if (typeof x === 'number' && typeof z === 'number') {
        this.helicopterState.x = x;
        this.helicopterState.z = z;
        this.helicopterState.y = terrainHeightAt(x, z);
        this.helicopter.group.position.set(x, this.helicopterState.y, z);
      }
      this.helicopter.group.rotation.set(0, this.helicopterState.yaw, 0);
    } else {
      this.droneState.fuel = fuelPct;
      this.droneState.health = healthPct;
    }
  }

  recallTruckNearPlayer(): void {
    const nx = this.px + 4.2;
    const nz = this.pz + 2.0;
    this.truckState.x = THREE.MathUtils.clamp(nx, -PLAYABLE_RADIUS + 4, PLAYABLE_RADIUS - 4);
    this.truckState.z = THREE.MathUtils.clamp(nz, -PLAYABLE_RADIUS + 4, PLAYABLE_RADIUS - 4);
    this.truckState.speed = 0;
    this.alignTruckToTerrain(this.truckState.x, this.truckState.z, this.truckState.yaw, 0, true);
    this.callbacks.onActionResult('خودروی ۴×۴ به نزدیکی موقعیت شما منتقل شد', 'success');
  }

  hideCollectedMinerals(ids: string[]): void {
    const set = new Set(ids);
    this.mineralMeshes.forEach((mesh, id) => {
      mesh.visible = !set.has(id);
    });
  }

  syncDrillRigs(holes: DrillHole[]): void {
    for (const h of holes) {
      if (this.spawnedDrillIds.has(h.id)) continue;
      this.spawnedDrillIds.add(h.id);
      const rig = createDrillRig(h.code);
      const y = terrainHeightAt(h.x, h.z);
      rig.position.set(h.x, y - 0.05, h.z);
      rig.rotation.y = (h.azimuthDeg * Math.PI) / 180;
      this.drillRigGroup.add(rig);
      const ob: CylinderObstacle = { x: h.x, z: h.z, r: 1.5 };
      const node: InteractableNode = {
        id: `rig_${h.id}`,
        kind: 'drill_rig',
        title: `دکل حفاری ${h.code}`,
        subtitle: `عمق ${h.depthM} متر · وضعیت: ${h.economicStatus}`,
        actionLabel: 'مشاهده لاگ مغزه حفاری',
        x: h.x,
        y: y + 1.8,
        z: h.z,
        maxDist: 6.5,
        drillHoleId: h.id,
      };
      this.obstacles.push(ob);
      this.obstacleHash.insert(ob);
      this.interactables.push(node);
      this.interactableHash.insert(node);
    }
  }

  captureFieldPhoto(): string {
    this.toolPivot.visible = false;
    this.weaponPivot.visible = false;
    this.renderer.render(this.scene, this.camera);
    const dataUrl = this.renderer.domElement.toDataURL('image/jpeg', 0.66);
    this.refreshFirstPersonHands();
    return dataUrl;
  }

  triggerPrimaryInteract(): void {
    this.audio.unlock();
    this.toolSwingTime = 0.42;

    if (!this.currentPrompt) {
      if (this.activeTool === 'hammer') {
        this.camera.getWorldDirection(_forward);
        const hitBoulder = !this.inUndergroundMine
          ? this.chunkStreamer?.findBoulderInFront(
              this.camera.position.x,
              this.camera.position.y,
              this.camera.position.z,
              _forward.x,
              _forward.y,
              _forward.z,
              4.8
            )
          : null;

        if (!hitBoulder) {
          this.callbacks.onActionResult(
            'سنگی جلوی چکش نیست — به یک سنگ یا رخنمون زمین‌شناسی واقعی ضربه بزنید',
            'info'
          );
          return;
        }

        // Struck an actual visible 3D boulder in the world
        this.audio.playHammerStrike();
        this.spawnRockChips();
        const region = getRegionAt(hitBoulder.x, hitBoulder.z);
        const rock = getBiomeFieldRock(region);
        this.spawnDroppedSpecimen(`biome_${region}`, rock.rockName);
        this.callbacks.onActionResult(
          `تکه سنگ «${rock.rockName}» شکسته شد — با [E] بردارید تا فلش‌کارت علمی باز شود`,
          'success'
        );
      } else if (this.activeTool === 'compass') {
        this.audio.playCompassClick();
      } else if (this.activeTool === 'xrf' || this.activeTool === 'magnetometer') {
        this.audio.playXRFScan();
      } else if (
        this.activeTool === 'soil' ||
        this.activeTool === 'sediment' ||
        this.activeTool === 'camera' ||
        this.activeTool === 'gps'
      ) {
        this.audio.playSuccess();
        this.callbacks.onTriggerInteract(
          {
            id: `tool_${this.activeTool}_${Date.now()}`,
            kind: 'station',
            title:
              this.activeTool === 'soil'
                ? 'نمونه‌برداری خاک'
                : this.activeTool === 'sediment'
                  ? 'نمونه‌برداری رسوب آبراهه'
                  : this.activeTool === 'gps'
                    ? 'ثبت نقطه مسیر GPS'
                    : 'ثبت عکس صحرایی',
            subtitle: 'اقدام صحرایی مستقیم',
            actionLabel: 'ثبت',
            distance: 0,
          },
          this.activeTool
        );
      }
      return;
    }

    if (this.currentPrompt.kind === 'outcrop') {
      if (this.activeTool === 'hammer') {
        this.audio.playHammerStrike();
        this.spawnRockChips();
      } else if (this.activeTool === 'xrf' || this.activeTool === 'magnetometer') {
        this.audio.playXRFScan();
      } else if (this.activeTool === 'compass') {
        this.audio.playCompassClick();
      } else {
        this.audio.playSuccess();
      }
    } else {
      this.audio.playSuccess();
    }

    this.callbacks.onTriggerInteract(this.currentPrompt, this.activeTool);
  }

  private spawnRockChips(): void {
    this.camera.getWorldDirection(_forward);
    const origin = _vec3.copy(this.camera.position).addScaledVector(_forward, 1.85);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(this.sharedChipGeo, this.sharedChipMat);
      m.position.copy(origin);
      this.scene.add(m);
      this.chipParticles.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 3.8,
          1.2 + Math.random() * 2.8,
          (Math.random() - 0.5) * 3.8
        ),
        life: 0.55 + Math.random() * 0.3,
      });
    }
  }

  private updatePlayer(dt: number): void {
    if (this.mode !== 'playing') return;

    // Combat timers & weapon pose/ADS interpolation
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) {
        (Object.keys(this.weaponsMap) as WeaponId[]).forEach((k) => {
          this.weaponsMap[k].muzzleFlash.visible = false;
        });
      }
    }
    if (this.vehicleMuzzleFlashTimer > 0) {
      this.vehicleMuzzleFlashTimer -= dt;
      if (this.vehicleMuzzleFlashTimer <= 0) {
        this.truck.turret.muzzleFlash.visible = false;
        this.boat.turret.muzzleFlash.visible = false;
        this.helicopter.turret.muzzleFlash.visible = false;
        this.airplane.leftGun.muzzleFlash.visible = false;
        this.airplane.rightGun.muzzleFlash.visible = false;
      }
    }
    this.vehicleRecoil = THREE.MathUtils.damp(this.vehicleRecoil, 0, 22, dt);
    this.vehicleShake = THREE.MathUtils.damp(this.vehicleShake, 0, 18, dt);
    const recoilOffset = -this.vehicleRecoil * 0.14;
    this.truck.turret.barrelGroup.position.z = recoilOffset;
    this.boat.turret.barrelGroup.position.z = recoilOffset;
    this.helicopter.turret.barrelGroup.position.z = recoilOffset;
    this.airplane.leftGun.barrelGroup.position.z = this.planeGunToggle ? recoilOffset * 1.15 : 0;
    this.airplane.rightGun.barrelGroup.position.z = !this.planeGunToggle ? recoilOffset * 1.15 : 0;
    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloadTimer = 0;
        const item = this.weaponInventory[this.activeWeapon];
        const def = getWeaponDef(this.activeWeapon);
        if (item) {
          const need = Math.max(0, def.magSize - item.magAmmo);
          const take = Math.min(need, item.reserveAmmo);
          item.magAmmo += take;
          item.reserveAmmo -= take;
          const relRig = this.weaponsMap[this.activeWeapon];
          if (relRig?.boltGroup) relRig.boltGroup.visible = true;
          this.callbacks.onWeaponStateTick?.(this.activeWeapon, item.magAmmo, item.reserveAmmo);
          this.callbacks.onActionResult(`خشاب‌گذاری ${def.name} تکمیل شد`, 'success');
        }
      }
    }
    // Continuous firing when mouse button or mobile trigger is held (on foot or in armed vehicle)
    if ((this.isFiringHeld || this.mobileFiringHeld) && this.fireCooldown <= 0) {
      if (this.controlMode === 'foot' && this.combatMode && this.reloadTimer <= 0) {
        const def = getWeaponDef(this.activeWeapon);
        if (def.autoFire) {
          this.fireActiveWeapon();
        }
      } else if (this.controlMode !== 'foot' && this.controlMode !== 'drone') {
        this.fireVehicleWeapon();
      }
    }

    this.weaponRecoil = THREE.MathUtils.damp(this.weaponRecoil, 0, 14, dt);
    this.boltKick = THREE.MathUtils.damp(this.boltKick, 0, 28, dt);

    const aimingNow =
      ((this.controlMode === 'foot' && this.combatMode) ||
        (this.controlMode !== 'foot' && this.controlMode !== 'drone')) &&
      (this.isAiming || this.mobileAiming);
    const activeWeaponDef = getWeaponDef(this.activeWeapon);
    const targetFov = aimingNow
      ? this.controlMode === 'foot'
        ? activeWeaponDef.adsFov
        : 46
      : 66;
    if (Math.abs(this.camera.fov - targetFov) > 0.08) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 15, dt);
      this.camera.updateProjectionMatrix();
    }

    const inputF =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) +
      this.mobileMoveY;
    const inputR =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) +
      this.mobileMoveX;

    let horizSpeed = 0;
    let sprinting = false;

    if (this.controlMode === 'truck') {
      const throttle = this.truckState.engineOn ? inputF : 0;
      const steerInput = -inputR;
      const maxSpd = 28.0; // Faster long-distance driving across the 2.4km world!
      if (this.truckState.engineOn && this.truckState.fuel > 0.2) {
        const accel = throttle !== 0 ? throttle * 16.5 : -this.truckState.speed * 1.9;
        this.truckState.speed = THREE.MathUtils.clamp(
          this.truckState.speed + accel * dt,
          -9.0,
          maxSpd
        );
        if (Math.abs(throttle) > 0.05) {
          this.truckState.fuel = Math.max(0, this.truckState.fuel - dt * 0.22);
          if (this.truckState.fuel <= 0.2) this.truckState.engineOn = false;
        }
      } else {
        this.truckState.speed *= 0.92;
      }

      const combinedSteer = THREE.MathUtils.clamp(steerInput + this.dragBankInput * 0.65, -1, 1);
      this.truckState.steer = THREE.MathUtils.damp(this.truckState.steer, combinedSteer * 0.42, 8, dt);
      this.dragBankInput = THREE.MathUtils.damp(this.dragBankInput, 0, 5.5, dt);
      if (Math.abs(this.truckState.speed) > 0.25) {
        const dir = this.truckState.speed >= 0 ? 1 : -1;
        this.truckState.yaw += steerInput * 0.42 * dt * 2.1 * dir * Math.min(1, Math.abs(this.truckState.speed) / 5);
      }

      let nx = this.truckState.x + Math.sin(this.truckState.yaw) * this.truckState.speed * dt;
      let nz = this.truckState.z + Math.cos(this.truckState.yaw) * this.truckState.speed * dt;
      const dOrig = Math.hypot(nx, nz);
      let collided = false;
      if (dOrig > PLAYABLE_RADIUS - 6) {
        nx *= (PLAYABLE_RADIUS - 6) / dOrig;
        nz *= (PLAYABLE_RADIUS - 6) / dOrig;
        collided = true;
      }

      // Real obstacle collision for 4x4 truck against tents, walls, outcrops, boulders & trees
      const truckR = 1.65;
      const obs = this.obstacleHash.queryRadius(nx, nz, 10, this.nearbyObstacles);
      for (let i = 0; i < obs.length; i++) {
        const ob = obs[i];
        if (ob.r <= 0.01) continue;
        const dx = nx - ob.x;
        const dz = nz - ob.z;
        const minD = ob.r + truckR;
        const d = Math.hypot(dx, dz);
        if (d < minD && d > 0.0001) {
          const push = (minD - d) / d;
          nx += dx * push;
          nz += dz * push;
          collided = true;
        }
      }

      if (this.labBuilding) {
        const lx = nx - this.labPos.x;
        const lz = nz - this.labPos.z;
        for (const b of this.labBuilding.wallBoxes) {
          const cx = THREE.MathUtils.clamp(lx, b.minX, b.maxX);
          const cz = THREE.MathUtils.clamp(lz, b.minZ, b.maxZ);
          const dx = lx - cx;
          const dz = lz - cz;
          const dSq = dx * dx + dz * dz;
          if (dSq < truckR * truckR && dSq > 0.00001) {
            const d = Math.sqrt(dSq);
            nx += (dx / d) * (truckR - d);
            nz += (dz / d) * (truckR - d);
            collided = true;
          }
        }
      }

      const envCol = this.chunkStreamer?.resolveVehicleCollision(nx, nz, 1.55);
      if (envCol?.hit) {
        nx = envCol.x;
        nz = envCol.z;
        collided = true;
      }

      if (collided) {
        if (Math.abs(this.truckState.speed) > 4.2) {
          this.vehicleShake = Math.min(1.0, this.vehicleShake + Math.min(0.55, Math.abs(this.truckState.speed) * 0.02));
          this.audio.playHammerStrike();
        }
        this.truckState.speed *= -0.18;
      }

      this.truckState.x = nx;
      this.truckState.z = nz;
      this.px = nx;
      this.pz = nz;
      this.chunkStreamer?.update(nx, nz);

      // Exact 4-wheel terrain contact suspension (NO tire sinking on hills or side slopes!)
      const bounce = Math.sin(this.elapsed * 14) * Math.min(0.032, Math.abs(this.truckState.speed) * 0.0022);
      this.py = this.alignTruckToTerrain(nx, nz, this.truckState.yaw, bounce, false, dt);
      this.truck.frontPivots.forEach((p) => (p.rotation.y = this.truckState.steer));
      this.truck.wheels.forEach((w) => (w.rotation.x += this.truckState.speed * dt * 2.2));

      horizSpeed = Math.abs(this.truckState.speed);
      // Smooth chase camera behind truck clearing roof turret with ZERO roll
      const chaseDist = aimingNow ? 6.2 : 8.6;
      const chaseH = aimingNow ? 3.35 : 4.15;
      const camX = nx - Math.sin(this.truckState.yaw) * chaseDist;
      const camZ = nz - Math.cos(this.truckState.yaw) * chaseDist;
      const camY = Math.max(terrainHeightAt(camX, camZ) + 2.1, this.py + chaseH);
      this.camera.position.set(camX, camY, camZ);
      const camShakeP = (Math.random() - 0.5) * this.vehicleShake * 0.014;
      const camShakeY = (Math.random() - 0.5) * this.vehicleShake * 0.014;
      this.yaw = this.truckState.yaw + Math.PI;
      const truckPitch = THREE.MathUtils.clamp(
        (aimingNow ? -0.06 : -0.095) + this.vehicleLookPitchOffset + camShakeP,
        -0.46,
        0.32
      );
      this.applyCameraOrientation(this.yaw + camShakeY, truckPitch);

      this.vehicleSyncTimer += dt;
      if (this.vehicleSyncTimer >= 1.2) {
        this.vehicleSyncTimer = 0;
        this.callbacks.onVehicleTick?.(
          'truck',
          this.truckState.fuel,
          this.truckState.health,
          nx,
          nz,
          this.truckState.yaw,
          this.truckState.engineOn
        );
      }
    } else if (this.controlMode === 'boat') {
      const throttle = this.boatState.engineOn ? inputF : 0;
      const steer = -inputR;
      const waterLevel = this.atmosphere.getWaterLevel();
      if (this.boatState.engineOn && this.boatState.fuel > 0.2) {
        const accel = throttle !== 0 ? throttle * 12.5 : -this.boatState.speed * 1.4;
        this.boatState.speed = THREE.MathUtils.clamp(this.boatState.speed + accel * dt, -6.0, 16.5);
        if (Math.abs(throttle) > 0.05) {
          this.boatState.fuel = Math.max(0, this.boatState.fuel - dt * 0.22);
          if (this.boatState.fuel <= 0.2) this.boatState.engineOn = false;
        }
      } else {
        this.boatState.speed *= 0.92;
      }
      this.boatState.yaw += steer * dt * 1.75;
      const candX = this.boatState.x + Math.sin(this.boatState.yaw) * this.boatState.speed * dt;
      const candZ = THREE.MathUtils.clamp(this.boatState.z + Math.cos(this.boatState.yaw) * this.boatState.speed * dt, -500, 600);
      let nx = candX;
      let nz = candZ;
      if (!isNavigableWater(candX, candZ)) {
        // Gently keep boat inside river/lake/sea shoreline
        if (lakeDistanceFactor(candX, candZ) < 1.15) {
          nx = this.boatState.x;
          nz = this.boatState.z;
          this.boatState.speed *= 0.35;
        } else {
          const rcx = riverCenterX(nz);
          nx = THREE.MathUtils.clamp(candX, rcx - 7.5, rcx + 7.5);
        }
      }
      this.boatState.x = nx;
      this.boatState.z = nz;
      this.px = nx;
      this.pz = nz;
      this.py = waterLevel;
      this.chunkStreamer?.update(nx, nz);

      const bob = Math.sin(this.elapsed * 2.8) * 0.08;
      this.boat.group.position.set(nx, waterLevel - 0.08 + bob, nz);
      this.boat.group.rotation.set(Math.sin(this.elapsed * 2.2) * 0.025, this.boatState.yaw, 0);
      if (this.boatState.engineOn) {
        this.boat.propeller.rotation.z += dt * (2 + Math.abs(this.boatState.speed) * 4);
      }

      horizSpeed = Math.abs(this.boatState.speed);
      const boatCamDist = aimingNow ? 5.5 : 7.8;
      const boatCamH = aimingNow ? 3.0 : 3.9;
      const camX = nx - Math.sin(this.boatState.yaw) * boatCamDist;
      const camZ = nz - Math.cos(this.boatState.yaw) * boatCamDist;
      this.camera.position.set(camX, waterLevel + boatCamH, camZ);
      const boatShakeP = (Math.random() - 0.5) * this.vehicleShake * 0.013;
      const boatShakeY = (Math.random() - 0.5) * this.vehicleShake * 0.013;
      this.yaw = this.boatState.yaw + Math.PI;
      const boatPitch = THREE.MathUtils.clamp(
        (aimingNow ? -0.055 : -0.095) + this.vehicleLookPitchOffset + boatShakeP,
        -0.44,
        0.30
      );
      this.applyCameraOrientation(this.yaw + boatShakeY, boatPitch);

      this.vehicleSyncTimer += dt;
      if (this.vehicleSyncTimer >= 1.2) {
        this.vehicleSyncTimer = 0;
        this.callbacks.onVehicleTick?.(
          'boat',
          this.boatState.fuel,
          this.boatState.health,
          nx,
          nz,
          this.boatState.yaw,
          this.boatState.engineOn
        );
      }
    } else if (this.controlMode === 'airplane') {
      const groundAt = terrainHeightAt(this.airplaneState.x, this.airplaneState.z);
      const agl = Math.max(0, this.airplaneState.y - groundAt);
      const airborne = agl > 0.45;
      const throttleDelta = inputF * 0.62 * dt;
      if (this.airplaneState.engineOn && this.airplaneState.fuel > 0.2) {
        this.airplaneState.throttle = THREE.MathUtils.clamp(this.airplaneState.throttle + throttleDelta, 0, 1);
        const targetSpd = this.airplaneState.throttle * 48.0;
        this.airplaneState.speed = THREE.MathUtils.damp(this.airplaneState.speed, targetSpd, 1.4, dt);
        this.airplaneState.fuel = Math.max(0, this.airplaneState.fuel - dt * (0.06 + this.airplaneState.throttle * 0.2));
        if (this.airplaneState.fuel <= 0.2) this.airplaneState.engineOn = false;
      } else {
        this.airplaneState.throttle = THREE.MathUtils.damp(this.airplaneState.throttle, 0, 2, dt);
        this.airplaneState.speed = THREE.MathUtils.damp(this.airplaneState.speed, 0, 0.9, dt);
      }

      const steerInput = -inputR;
      const turnRate = airborne ? 1.05 : Math.min(1.1, this.airplaneState.speed * 0.09);
      this.airplaneState.yaw += steerInput * turnRate * dt;

      const climbInput = THREE.MathUtils.clamp(
        (this.keys.has('Space') ? 1 : 0) -
          (this.keys.has('KeyC') ? 1 : 0) +
          this.mobileFlightLift +
          this.dragClimbInput,
        -1,
        1
      );
      this.dragClimbInput = THREE.MathUtils.damp(this.dragClimbInput, 0, 2.4, dt);
      const liftRatio = THREE.MathUtils.clamp((this.airplaneState.speed - 14) / 14, 0, 1);
      let verticalVel = 0;
      if (liftRatio > 0.1) {
        verticalVel = climbInput * 14.5 * liftRatio;
        if (!airborne && this.airplaneState.speed > 20 && inputF > 0.1 && Math.abs(climbInput) < 0.05) {
          verticalVel = 3.2; // Natural takeoff rotation once above liftoff speed
        }
      } else if (airborne) {
        verticalVel = -5.5; // Gentle glide sink below stall speed
      }

      this.airplaneState.x += Math.sin(this.airplaneState.yaw) * this.airplaneState.speed * dt;
      this.airplaneState.z += Math.cos(this.airplaneState.yaw) * this.airplaneState.speed * dt;
      const dOrig = Math.hypot(this.airplaneState.x, this.airplaneState.z);
      if (dOrig > PLAYABLE_RADIUS - 18) {
        this.airplaneState.x *= (PLAYABLE_RADIUS - 18) / dOrig;
        this.airplaneState.z *= (PLAYABLE_RADIUS - 18) / dOrig;
      }

      const nextGround = Math.max(WATER_LEVEL + 0.2, terrainHeightAt(this.airplaneState.x, this.airplaneState.z));
      this.airplaneState.y = THREE.MathUtils.clamp(
        this.airplaneState.y + verticalVel * dt,
        nextGround,
        nextGround + 145
      );
      const isNowAirborne = this.airplaneState.y - nextGround > 0.35;

      if (isNowAirborne && this.airplaneState.y <= nextGround + 0.45 && this.airplaneState.speed > 14) {
        const crashPos = new THREE.Vector3(this.airplaneState.x, this.airplaneState.y, this.airplaneState.z);
        this.detonateExplosionAt(crashPos, 14, 300);
        this.callbacks.onActionResult('برخورد هواپیما با کوه / زمین! انفجار و بازگشت به فرودگاه', 'warn');
        this.exitVehicle();
        this.airplaneState.x = AIRPORT_POS.x;
        this.airplaneState.z = AIRPORT_POS.z + 32;
        this.airplaneState.y = terrainHeightAt(AIRPORT_POS.x, AIRPORT_POS.z + 32);
        this.airplaneState.speed = 0;
        this.airplaneState.throttle = 0;
        return;
      }

      // Apply bank roll & pitch tilt strictly to 3D airplane mesh (camera roll stays 0!)
      const effectiveAirSteer = THREE.MathUtils.clamp(steerInput + this.dragBankInput * 0.9, -1, 1);
      this.dragBankInput = THREE.MathUtils.damp(this.dragBankInput, 0, 4.5, dt);
      const targetBank = isNowAirborne ? effectiveAirSteer * 0.44 : 0;
      const targetPitch = isNowAirborne ? -THREE.MathUtils.clamp(verticalVel / 18, -0.35, 0.35) : 0;
      this.airplaneState.bankRoll = THREE.MathUtils.damp(this.airplaneState.bankRoll, targetBank, 5.5, dt);
      this.airplaneState.pitchTilt = THREE.MathUtils.damp(this.airplaneState.pitchTilt, targetPitch, 5.5, dt);

      this.airplane.group.position.set(this.airplaneState.x, this.airplaneState.y, this.airplaneState.z);
      this.airplane.group.rotation.order = 'YXZ';
      this.airplane.group.rotation.set(this.airplaneState.pitchTilt, this.airplaneState.yaw, this.airplaneState.bankRoll);
      if (this.airplaneState.engineOn) {
        this.airplane.propeller.rotation.z += dt * (16 + this.airplaneState.speed * 1.9);
      }

      this.px = this.airplaneState.x;
      this.py = this.airplaneState.y;
      this.pz = this.airplaneState.z;
      this.chunkStreamer?.update(this.px, this.pz);
      horizSpeed = this.airplaneState.speed;

      this.vehicleLookPitchOffset = THREE.MathUtils.damp(this.vehicleLookPitchOffset, 0, 0.85, dt);
      const camDist = aimingNow ? 10.6 : 14.0;
      const camH = (aimingNow ? 4.45 : 5.35) - this.vehicleLookPitchOffset * 1.4;
      const camX = this.px - Math.sin(this.airplaneState.yaw) * camDist;
      const camZ = this.pz - Math.cos(this.airplaneState.yaw) * camDist;
      const camY = Math.max(terrainHeightAt(camX, camZ) + 2.6, this.py + camH);
      this.camera.position.set(camX, camY, camZ);
      const airShakeP = (Math.random() - 0.5) * this.vehicleShake * 0.016;
      const airShakeY = (Math.random() - 0.5) * this.vehicleShake * 0.016;
      this.yaw = this.airplaneState.yaw + Math.PI;
      const airPitch = THREE.MathUtils.clamp(
        (aimingNow ? -0.055 : -0.09) + this.vehicleLookPitchOffset + airShakeP,
        -0.44,
        0.28
      );
      this.applyCameraOrientation(this.yaw + airShakeY, airPitch);

      this.vehicleSyncTimer += dt;
      if (this.vehicleSyncTimer >= 1.2) {
        this.vehicleSyncTimer = 0;
        this.callbacks.onVehicleTick?.(
          'airplane',
          this.airplaneState.fuel,
          this.airplaneState.health,
          this.airplaneState.x,
          this.airplaneState.z,
          this.airplaneState.yaw,
          this.airplaneState.engineOn
        );
      }
    } else if (this.controlMode === 'helicopter') {
      const targetRpm = this.helicopterState.engineOn && this.helicopterState.fuel > 0.2 ? 1.0 : 0.0;
      this.helicopterState.rotorRpm = THREE.MathUtils.damp(this.helicopterState.rotorRpm, targetRpm, 1.8, dt);

      if (this.helicopterState.engineOn && this.helicopterState.fuel > 0.2) {
        this.helicopterState.fuel = Math.max(0, this.helicopterState.fuel - dt * 0.14);
        if (this.helicopterState.fuel <= 0.2) this.helicopterState.engineOn = false;
      }

      const groundAt = terrainHeightAt(this.helicopterState.x, this.helicopterState.z);
      const agl = Math.max(0, this.helicopterState.y - groundAt);
      const collective = THREE.MathUtils.clamp(
        (this.keys.has('Space') ? 1 : 0) -
          (this.keys.has('KeyC') ? 1 : 0) +
          this.mobileFlightLift +
          this.dragClimbInput,
        -1,
        1
      );
      this.dragClimbInput = THREE.MathUtils.damp(this.dragClimbInput, 0, 2.6, dt);

      let vertVel = 0;
      if (this.helicopterState.rotorRpm > 0.65) {
        vertVel = collective > 0 ? collective * 12.5 : collective < 0 ? collective * 10.5 : 0;
      } else if (agl > 0.15) {
        vertVel = -6.5; // Descend smoothly if engine cut
      }

      const canFlyHoriz = this.helicopterState.rotorRpm > 0.6 && agl > 0.45;
      const targetFwd = canFlyHoriz ? inputF * 29.0 : 0;
      this.helicopterState.forwardSpeed = THREE.MathUtils.damp(this.helicopterState.forwardSpeed, targetFwd, 3.2, dt);
      const yawTurn = (canFlyHoriz || agl > 0.1) ? -inputR * 1.45 : 0;
      this.helicopterState.yaw += yawTurn * dt;

      this.helicopterState.x += Math.sin(this.helicopterState.yaw) * this.helicopterState.forwardSpeed * dt;
      this.helicopterState.z += Math.cos(this.helicopterState.yaw) * this.helicopterState.forwardSpeed * dt;
      const dOrig = Math.hypot(this.helicopterState.x, this.helicopterState.z);
      if (dOrig > PLAYABLE_RADIUS - 14) {
        this.helicopterState.x *= (PLAYABLE_RADIUS - 14) / dOrig;
        this.helicopterState.z *= (PLAYABLE_RADIUS - 14) / dOrig;
      }

      const nextGround = Math.max(WATER_LEVEL + 0.15, terrainHeightAt(this.helicopterState.x, this.helicopterState.z));
      this.helicopterState.y = THREE.MathUtils.clamp(
        this.helicopterState.y + vertVel * dt,
        nextGround,
        nextGround + 135
      );
      const nowAgl = this.helicopterState.y - nextGround;

      if (this.helicopterState.rotorRpm > 0.5 && nowAgl < 0.25 && Math.abs(this.helicopterState.forwardSpeed) > 10) {
        const crashPos = new THREE.Vector3(this.helicopterState.x, this.helicopterState.y, this.helicopterState.z);
        this.detonateExplosionAt(crashPos, 12, 280);
        this.callbacks.onActionResult('برخورد شدید هلیکوپتر با موانع کوهستانی! انفجار و بازگشت به پایگاه', 'warn');
        this.exitVehicle();
        this.helicopterState.x = BASE_HELIPAD_POS.x;
        this.helicopterState.z = BASE_HELIPAD_POS.z;
        this.helicopterState.y = terrainHeightAt(BASE_HELIPAD_POS.x, BASE_HELIPAD_POS.z);
        this.helicopterState.forwardSpeed = 0;
        return;
      }

      this.helicopterState.pitchTilt = THREE.MathUtils.damp(
        this.helicopterState.pitchTilt,
        nowAgl > 0.4 ? (this.helicopterState.forwardSpeed / 29) * 0.22 : 0,
        5,
        dt
      );
      const effectiveHeliSteer = THREE.MathUtils.clamp(-inputR + this.dragBankInput * 0.9, -1, 1);
      this.dragBankInput = THREE.MathUtils.damp(this.dragBankInput, 0, 4.5, dt);
      this.helicopterState.bankRoll = THREE.MathUtils.damp(
        this.helicopterState.bankRoll,
        nowAgl > 0.4 ? effectiveHeliSteer * 0.24 : 0,
        5,
        dt
      );

      this.helicopter.group.position.set(this.helicopterState.x, this.helicopterState.y, this.helicopterState.z);
      this.helicopter.group.rotation.order = 'YXZ';
      this.helicopter.group.rotation.set(
        this.helicopterState.pitchTilt,
        this.helicopterState.yaw,
        this.helicopterState.bankRoll
      );

      this.px = this.helicopterState.x;
      this.py = this.helicopterState.y;
      this.pz = this.helicopterState.z;
      this.chunkStreamer?.update(this.px, this.pz);
      horizSpeed = Math.abs(this.helicopterState.forwardSpeed);

      this.vehicleLookPitchOffset = THREE.MathUtils.damp(this.vehicleLookPitchOffset, 0, 0.85, dt);
      const camDist = aimingNow ? 9.0 : 12.6;
      const camH = (aimingNow ? 3.95 : 5.15) - this.vehicleLookPitchOffset * 1.4;
      const camX = this.px - Math.sin(this.helicopterState.yaw) * camDist;
      const camZ = this.pz - Math.cos(this.helicopterState.yaw) * camDist;
      const camY = Math.max(terrainHeightAt(camX, camZ) + 2.4, this.py + camH);
      this.camera.position.set(camX, camY, camZ);
      const heliShakeP = (Math.random() - 0.5) * this.vehicleShake * 0.015;
      const heliShakeY = (Math.random() - 0.5) * this.vehicleShake * 0.015;
      this.yaw = this.helicopterState.yaw + Math.PI;
      const heliPitch = THREE.MathUtils.clamp(
        (aimingNow ? -0.055 : -0.095) + this.vehicleLookPitchOffset + heliShakeP,
        -0.52,
        0.32
      );
      this.applyCameraOrientation(this.yaw + heliShakeY, heliPitch);

      this.vehicleSyncTimer += dt;
      if (this.vehicleSyncTimer >= 1.2) {
        this.vehicleSyncTimer = 0;
        this.callbacks.onVehicleTick?.(
          'helicopter',
          this.helicopterState.fuel,
          this.helicopterState.health,
          this.helicopterState.x,
          this.helicopterState.z,
          this.helicopterState.yaw,
          this.helicopterState.engineOn
        );
      }
    } else if (this.controlMode === 'drone') {
      const lift =
        (this.keys.has('Space') ? 1 : 0) -
        (this.keys.has('KeyC') ? 1 : 0) +
        this.mobileDroneLift;
      _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      const spd = 16;
      if (this.droneState.fuel > 0.2) {
        this.droneState.x += (_forward.x * inputF + _right.x * inputR) * spd * dt;
        this.droneState.z += (_forward.z * inputF + _right.z * inputR) * spd * dt;
        this.droneState.y += lift * 9 * dt;
        this.droneState.fuel = Math.max(0, this.droneState.fuel - dt * 0.72);
      }
      const dist = Math.hypot(this.droneState.x, this.droneState.z);
      if (dist > PLAYABLE_RADIUS) {
        this.droneState.x *= PLAYABLE_RADIUS / dist;
        this.droneState.z *= PLAYABLE_RADIUS / dist;
      }
      const groundAt = terrainHeightAt(this.droneState.x, this.droneState.z);
      this.droneState.y = THREE.MathUtils.clamp(this.droneState.y, groundAt + 2.5, groundAt + 55);
      this.drone.group.position.set(this.droneState.x, this.droneState.y, this.droneState.z);
      this.drone.rotors.forEach((r) => (r.rotation.y += dt * 36));
      horizSpeed = Math.hypot(inputF, inputR) * spd;

      this.camera.position.set(this.droneState.x, this.droneState.y - 0.35, this.droneState.z);
      this.applyCameraOrientation(this.yaw, this.pitch);

      this.vehicleSyncTimer += dt;
      if (this.vehicleSyncTimer >= 1.2) {
        this.vehicleSyncTimer = 0;
        this.callbacks.onVehicleTick?.('drone', this.droneState.fuel, this.droneState.health, this.droneState.x, this.droneState.z);
      }
    } else {
      // Standard upright first-person foot exploration
      sprinting =
        (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.mobileSprint) &&
        !this.crouching &&
        inputF > 0.1;

      const maxSpeed = this.crouching ? 3.2 : sprinting ? 9.6 : 6.1;

      _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

      const wishX = _forward.x * inputF + _right.x * inputR;
      const wishZ = _forward.z * inputF + _right.z * inputR;
      const wishLen = Math.hypot(wishX, wishZ);
      const normX = wishLen > 0.001 ? (wishX / Math.max(1, wishLen)) * maxSpeed : 0;
      const normZ = wishLen > 0.001 ? (wishZ / Math.max(1, wishLen)) * maxSpeed : 0;

      this.vx = THREE.MathUtils.damp(this.vx, normX, 11, dt);
      this.vz = THREE.MathUtils.damp(this.vz, normZ, 11, dt);

      let nextX = this.px + this.vx * dt;
      let nextZ = this.pz + this.vz * dt;

      const distOrigin = Math.hypot(nextX, nextZ);
      if (distOrigin > PLAYABLE_RADIUS) {
        const pull = PLAYABLE_RADIUS / distOrigin;
        nextX *= pull;
        nextZ *= pull;
      }

      const playerR = 0.52;
      if (this.inUndergroundMine) {
        // Confine strictly inside walkable underground mine gallery walls
        nextX = THREE.MathUtils.clamp(nextX, 65 - 2.4, 65 + 2.4);
        nextZ = THREE.MathUtils.clamp(nextZ, -84, -42);
      } else {
        const obs = this.obstacleHash.queryRadius(nextX, nextZ, 8, this.nearbyObstacles);
        for (let i = 0; i < obs.length; i++) {
          const ob = obs[i];
          if (ob.r <= 0.01) continue;
          const dx = nextX - ob.x;
          const dz = nextZ - ob.z;
          const minD = ob.r + playerR;
          const d = Math.hypot(dx, dz);
          if (d < minD && d > 0.0001) {
            const push = (minD - d) / d;
            nextX += dx * push;
            nextZ += dz * push;
          }
        }

        // Physical enterable laboratory wall AABB collision (leaves 2.6m open front doorway!)
        if (this.labBuilding) {
          const lx = nextX - this.labPos.x;
          const lz = nextZ - this.labPos.z;
          for (const b of this.labBuilding.wallBoxes) {
            const cx = THREE.MathUtils.clamp(lx, b.minX, b.maxX);
            const cz = THREE.MathUtils.clamp(lz, b.minZ, b.maxZ);
            const dx = lx - cx;
            const dz = lz - cz;
            const dSq = dx * dx + dz * dz;
            if (dSq < playerR * playerR && dSq > 0.00001) {
              const d = Math.sqrt(dSq);
              nextX += (dx / d) * (playerR - d);
              nextZ += (dz / d) * (playerR - d);
            }
          }
        }
      }

      this.px = nextX;
      this.pz = nextZ;

      let groundY: number;
      if (this.inUndergroundMine) {
        groundY = -80;
        this.activeLadder = null;
      } else {
        const waterFloor = this.atmosphere.getWaterLevel() - 0.55;
        groundY = Math.max(terrainHeightAt(this.px, this.pz), waterFloor);
        // Step up onto laboratory interior floor cleanly
        const lx = this.px - this.labPos.x;
        const lz = this.pz - this.labPos.z;
        if (Math.abs(lx) < this.labBuilding.width / 2 && Math.abs(lz) < this.labBuilding.depth / 2) {
          groundY = Math.max(groundY, this.labPos.y + 0.24);
        }

        // Watchtower elevated decks & climbable ladders
        const ladders = this.population.getLadders();
        let nearLadder: ClimbableLadder | null = null;
        let bestLadDist = 1.2;
        for (let i = 0; i < ladders.length; i++) {
          const l = ladders[i];
          if (
            Math.abs(this.px - l.deckX) <= l.deckHalfSize &&
            Math.abs(this.pz - l.deckZ) <= l.deckHalfSize &&
            this.py >= l.topY - 0.9
          ) {
            groundY = Math.max(groundY, l.topY);
          }
          const ld = Math.hypot(this.px - l.x, this.pz - l.z);
          if (ld < bestLadDist && this.py >= l.baseY - 0.65 && this.py <= l.topY + 0.45) {
            bestLadDist = ld;
            nearLadder = l;
          }
        }

        const wantClimbUp = inputF > 0.2 || this.keys.has('Space');
        const wantClimbDown = inputF < -0.2 || this.keys.has('KeyC');
        if (!this.activeLadder && nearLadder) {
          const fromBottom = this.py < nearLadder.topY - 0.5 && wantClimbUp;
          const fromTop = this.py >= nearLadder.topY - 0.5 && wantClimbDown;
          if (fromBottom || fromTop) {
            this.activeLadder = nearLadder;
            this.vy = 0;
            this.vx = 0;
            this.vz = 0;
            if (this.elapsed - this.lastLadderToastAt > 12) {
              this.lastLadderToastAt = this.elapsed;
              this.callbacks.onActionResult('بالا رفتن از نردبان برجک (W/Space: بالا | S/C: پایین)', 'info');
            }
          }
        }

        this.chunkStreamer?.update(this.px, this.pz);
      }

      if (this.activeLadder) {
        const l = this.activeLadder;
        const ld = Math.hypot(this.px - l.x, this.pz - l.z);
        if (ld > 1.85) {
          this.activeLadder = null;
        } else {
          const climbDir =
            (inputF > 0.15 || this.keys.has('Space') ? 1 : 0) -
            (inputF < -0.15 || this.keys.has('KeyC') ? 1 : 0);
          // Align player neatly in front of the ladder rungs while climbing
          this.px = THREE.MathUtils.damp(this.px, l.x + l.normalX * 0.36, 9, dt);
          this.pz = THREE.MathUtils.damp(this.pz, l.z + l.normalZ * 0.36, 9, dt);
          this.vx = 0;
          this.vz = 0;
          this.vy = 0;
          this.py += climbDir * 4.4 * dt;
          this.grounded = true;
          if (climbDir !== 0) {
            this.ladderStepAccum += Math.abs(climbDir) * 4.4 * dt;
            if (this.ladderStepAccum >= 0.42) {
              this.ladderStepAccum = 0;
              this.audio.playFootstep(false);
            }
          }
          if (this.py >= l.topY && climbDir > 0) {
            this.py = l.topY;
            this.px = l.deckX + l.normalX * 0.55;
            this.pz = l.deckZ + l.normalZ * 0.55;
            this.activeLadder = null;
          } else if (this.py <= l.baseY && climbDir <= 0) {
            this.py = l.baseY;
            this.activeLadder = null;
          }
        }
      } else {
        this.vy -= 17.5 * dt;
        this.py += this.vy * dt;
        if (this.py <= groundY) {
          this.py = groundY;
          this.vy = 0;
          this.grounded = true;
        }
      }

      const targetEye = this.crouching ? 1.05 : 1.72;
      this.currentEyeHeight = THREE.MathUtils.damp(this.currentEyeHeight, targetEye, 10, dt);

      horizSpeed = Math.hypot(this.vx, this.vz);
      if (this.grounded && horizSpeed > 0.65) {
        this.headBobPhase += dt * (sprinting ? 11.5 : 7.8);
        this.footstepAccum += dt * horizSpeed;
        const stepLen = sprinting ? 2.85 : 2.35;
        if (this.footstepAccum >= stepLen) {
          this.footstepAccum = 0;
          this.audio.playFootstep(sprinting);
        }
      } else {
        this.headBobPhase = THREE.MathUtils.damp(this.headBobPhase, 0, 6, dt);
      }

      const bobY =
        this.grounded && horizSpeed > 0.65
          ? Math.sin(this.headBobPhase) * (sprinting ? 0.06 : 0.032)
          : 0;

      this.camera.position.set(this.px, this.py + this.currentEyeHeight + bobY, this.pz);
      this.applyCameraOrientation(this.yaw, this.pitch);

      // Tool sway & strike animation
      let swingAngle = 0;
      if (this.toolSwingTime > 0) {
        this.toolSwingTime = Math.max(0, this.toolSwingTime - dt);
        const p = 1 - this.toolSwingTime / 0.42;
        swingAngle = Math.sin(p * Math.PI) * 0.65;
      }
      this.toolPivot.position.set(
        Math.cos(this.headBobPhase * 0.5) * 0.012,
        Math.sin(this.headBobPhase) * 0.014,
        0
      );
      this.toolPivot.rotation.set(-swingAngle, 0, swingAngle * 0.12);

      // Firearm sway, ADS interpolation, tactical sprint tilt, bolt blowback & recoil kick
      const activeRig = this.weaponsMap[this.activeWeapon];
      if (activeRig) {
        const targetPos = aimingNow ? activeRig.adsPos : activeRig.restPos;
        activeRig.group.position.lerp(targetPos, Math.min(1, dt * 16));
        if (activeRig.boltGroup) {
          activeRig.boltGroup.position.z = this.boltKick * 0.055;
        }
        const reloadTilt = this.reloadTimer > 0 ? Math.sin(this.reloadTimer * 7) * 0.35 - 0.45 : 0;
        const sprintTiltY = sprinting && !aimingNow && this.reloadTimer <= 0 && this.weaponRecoil < 0.08 ? 0.48 : 0;
        const sprintTiltX = sprinting && !aimingNow && this.reloadTimer <= 0 && this.weaponRecoil < 0.08 ? -0.14 : 0;
        this.weaponPivot.position.set(
          Math.cos(this.headBobPhase * 0.5) * (aimingNow ? 0.0015 : 0.009) - sprintTiltY * 0.08,
          Math.sin(this.headBobPhase) * (aimingNow ? 0.002 : 0.01) - (this.reloadTimer > 0 ? 0.06 : 0),
          this.weaponRecoil * (aimingNow ? 0.036 : 0.065)
        );
        this.weaponPivot.rotation.set(
          this.weaponRecoil * (aimingNow ? 0.09 : 0.16) + reloadTilt + sprintTiltX,
          sprintTiltY,
          0
        );
      }
    }

    // Idle spin for helicopter rotor & airport beacons regardless of current vehicle
    if (this.controlMode !== 'helicopter') {
      const targetIdle = 0;
      this.helicopterState.rotorRpm = THREE.MathUtils.damp(this.helicopterState.rotorRpm, targetIdle, 1.5, dt);
    }
    if (this.helicopter && this.helicopterState.rotorRpm > 0.02) {
      const rotStep = dt * 28 * this.helicopterState.rotorRpm;
      this.helicopter.mainRotor.rotation.y += rotStep;
      this.helicopter.tailRotor.rotation.x += rotStep * 1.8;
    }

    this.audio.updateAmbience(this.py, distanceToRiver(this.px, this.pz));
    if (this.controlMode === 'airplane') {
      this.audio.updateVehicleAudio(
        'airplane',
        this.airplaneState.engineOn,
        Math.abs(this.airplaneState.speed),
        this.airplaneState.throttle
      );
    } else if (this.controlMode === 'helicopter') {
      this.audio.updateVehicleAudio(
        'helicopter',
        this.helicopterState.engineOn,
        Math.abs(this.helicopterState.forwardSpeed),
        this.helicopterState.rotorRpm
      );
    } else if (this.controlMode === 'truck') {
      this.audio.updateVehicleAudio('truck', this.truckState.engineOn, Math.abs(this.truckState.speed), 0);
    } else if (this.controlMode === 'boat') {
      this.audio.updateVehicleAudio('boat', this.boatState.engineOn, Math.abs(this.boatState.speed), 0);
    } else {
      this.audio.updateVehicleAudio(this.controlMode, false, 0, 0);
    }
    if (this.controlMode === 'foot') {
      this.updateInteractionPrompt();
    } else if (this.currentPrompt) {
      this.currentPrompt = null;
      this.callbacks.onInteractPrompt(null);
    }

    // Check discovery of new open-world POIs!
    this.discoveryTimer += dt;
    if (this.discoveryTimer >= 0.9 && !this.inUndergroundMine) {
      this.discoveryTimer = 0;
      for (const loc of WORLD_LOCATIONS) {
        if (this.discoveredLocations.has(loc.id)) continue;
        if (Math.hypot(this.px - loc.x, this.pz - loc.z) <= loc.discoverRadius) {
          this.discoveredLocations.add(loc.id);
          this.callbacks.onDiscoverLocation?.(loc);
          this.audio.playSuccess();
        }
      }
    }

    this.nearbyHostileAlert = this.population.update(
      dt,
      this.elapsed,
      this.px,
      this.py,
      this.pz,
      this.crouching,
      this.inUndergroundMine,
      this.controlMode !== 'foot',
      this.callbacks.onPlayerDamaged
    );

    this.hudTimer += dt;
    if (this.hudTimer >= 0.18) {
      this.hudTimer = 0;
      const curX = this.controlMode === 'drone' ? this.droneState.x : this.px;
      const curY = this.controlMode === 'drone' ? this.droneState.y : this.py;
      const curZ = this.controlMode === 'drone' ? this.droneState.z : this.pz;
      const heading = ((-THREE.MathUtils.radToDeg(this.yaw) % 360) + 360) % 360;
      const activeFuel =
        this.controlMode === 'truck'
          ? this.truckState.fuel
          : this.controlMode === 'boat'
            ? this.boatState.fuel
            : this.controlMode === 'airplane'
              ? this.airplaneState.fuel
              : this.controlMode === 'helicopter'
                ? this.helicopterState.fuel
                : this.controlMode === 'drone'
                  ? this.droneState.fuel
                  : 100;
      const groundHere = this.inUndergroundMine ? -80 : terrainHeightAt(curX, curZ);
      const aglM = Math.max(0, Math.round(curY - groundHere));
      const activeW = this.weaponInventory[this.activeWeapon];
      const activeDef = getWeaponDef(this.activeWeapon);

      this.camera.getWorldDirection(_forward);
      const targetSkip =
        this.controlMode === 'airplane'
          ? 16.0
          : this.controlMode === 'helicopter'
            ? 14.0
            : this.controlMode === 'truck'
              ? 9.2
              : this.controlMode === 'boat'
                ? 8.6
                : 0;
      const targetOrigin =
        targetSkip > 0 ? this.camera.position.clone().addScaledVector(_forward, targetSkip) : this.camera.position;
      const targetedEntity =
        this.controlMode !== 'drone' && !this.inUndergroundMine
          ? this.population.getTargetedEntity(
              targetOrigin,
              _forward,
              this.controlMode === 'foot' ? 95 : 155
            )
          : null;

      const snapshot: PlayerSnapshot = {
        x: curX,
        y: curY,
        z: curZ,
        yaw: this.yaw,
        pitch: this.pitch,
        headingDeg: Math.round(heading),
        region: getRegionAt(curX, curZ),
        gps: worldToGPS(curX, curY, curZ),
        crouching: this.crouching,
        sprinting,
        speed: horizSpeed,
        controlMode: this.controlMode,
        vehicleSpeedKmh: Math.round(horizSpeed * 3.6),
        vehicleFuelPct: Math.round(activeFuel),
        vehicleEngineOn:
          this.controlMode === 'truck'
            ? this.truckState.engineOn
            : this.controlMode === 'boat'
              ? this.boatState.engineOn
              : this.controlMode === 'airplane'
                ? this.airplaneState.engineOn
                : this.controlMode === 'helicopter'
                  ? this.helicopterState.engineOn
                  : true,
        droneAltitudeM: this.controlMode === 'drone' ? aglM : 0,
        aircraftAltitudeM:
          this.controlMode === 'airplane' || this.controlMode === 'helicopter' ? aglM : 0,
        aircraftThrottlePct:
          this.controlMode === 'airplane'
            ? Math.round(this.airplaneState.throttle * 100)
            : this.controlMode === 'helicopter'
              ? Math.round(this.helicopterState.rotorRpm * 100)
              : 0,
        truckPos: { x: this.truckState.x, z: this.truckState.z },
        boatPos: { x: this.boatState.x, z: this.boatState.z },
        airplanePos: { x: this.airplaneState.x, z: this.airplaneState.z },
        helicopterPos: { x: this.helicopterState.x, z: this.helicopterState.z },
        weather: this.atmosphere.getWeather().condition,
        nearbyHostileAlert: this.nearbyHostileAlert,
        combatMode: this.combatMode && this.controlMode === 'foot',
        activeWeapon: this.activeWeapon,
        weaponMagAmmo: activeW?.magAmmo ?? 0,
        weaponMagSize: activeDef.magSize,
        weaponReserveAmmo: activeW?.reserveAmmo ?? 0,
        weaponReloading: this.reloadTimer > 0,
        weaponAiming: aimingNow,
        targetedEntity,
        radarEntities: this.collectRadarEntities(curX, curZ),
      };
      this.callbacks.onHudTick(snapshot, this.lastFps);
    }
  }

  private collectRadarEntities(curX: number, curZ: number): RadarEntity[] {
    const list: RadarEntity[] = [
      { id: 'rad_airport', kind: 'airport', x: AIRPORT_POS.x, z: AIRPORT_POS.z, label: 'فرودگاه قزوین', color: '#8fd3ff' },
      { id: 'rad_heli_base', kind: 'helipad', x: BASE_HELIPAD_POS.x, z: BASE_HELIPAD_POS.z, label: 'سکوی بالگرد', color: '#8fd3ff' },
      { id: 'rad_plane', kind: 'aircraft', x: this.airplaneState.x, z: this.airplaneState.z, label: 'هواپیما', color: '#f4f1e8' },
      { id: 'rad_heli', kind: 'helicopter', x: this.helicopterState.x, z: this.helicopterState.z, label: 'بالگرد', color: '#ffc857' },
      { id: 'rad_truck', kind: 'truck', x: this.truckState.x, z: this.truckState.z, label: 'خودرو ۴×۴', color: '#e0a854' },
      { id: 'rad_boat', kind: 'boat', x: this.boatState.x, z: this.boatState.z, label: 'قایق', color: '#58c7e0' },
    ];

    for (const loc of WORLD_LOCATIONS) {
      if (loc.category === 'سکونتگاه' || loc.category === 'پایگاه' || loc.category === 'پژوهشی') {
        if (this.discoveredLocations.has(loc.id) || Math.hypot(loc.x - curX, loc.z - curZ) < 165) {
          list.push({ id: `rad_${loc.id}`, kind: 'settlement', x: loc.x, z: loc.z, label: loc.name, color: '#a8e6cf' });
        }
      }
    }

    const mineralRange = 130 + (this.scannerTier - 1) * 45;
    for (const min of MINERALS) {
      if (!this.mineralMeshes.get(min.id)?.visible) continue;
      if (Math.hypot(min.x - curX, min.z - curZ) <= mineralRange) {
        const isRare = min.rarity === 'نادر' || min.rarity === 'حماسی' || min.rarity === 'افسانه‌ای';
        list.push({
          id: `rad_min_${min.id}`,
          kind: isRare ? 'gem' : 'mineral',
          x: min.x,
          z: min.z,
          label: min.name,
          color: isRare ? '#d47cff' : '#52d6a9',
        });
      }
    }

    list.push(...this.population.getRadarEntities(curX, curZ, this.scannerTier, this.inUndergroundMine));
    return list;
  }

  private updateInteractionPrompt(): void {
    this.camera.getWorldDirection(_forward);
    let best: InteractionPrompt | null = null;
    let bestScore = Infinity;

    // Check living NPC dialogue, faction flag, ammo crate, or guarded depot crate nearby
    const npcOrCrate = this.population?.getNearestInteraction(
      this.camera.position.x,
      this.camera.position.z
    );
    if (npcOrCrate && npcOrCrate.distance < bestScore) {
      bestScore = npcOrCrate.distance;
      best = npcOrCrate;
    }

    // Check proximity to parked Airplane
    const apDist = Math.hypot(this.airplaneState.x - this.camera.position.x, this.airplaneState.z - this.camera.position.z);
    if (apDist < 6.8 && apDist < bestScore) {
      bestScore = apDist;
      best = {
        id: 'exp_airplane_dynamic',
        kind: 'aircraft',
        title: 'هواپیمای اکتشافی IKIU-Sky',
        subtitle: `سوخت: ${Math.round(this.airplaneState.fuel)}٪`,
        actionLabel: 'سوار شدن و پرواز با هواپیما',
        distance: Math.round(apDist * 10) / 10,
      };
    }

    // Check proximity to parked Helicopter
    const hDist = Math.hypot(this.helicopterState.x - this.camera.position.x, this.helicopterState.z - this.camera.position.z);
    if (hDist < 6.2 && hDist < bestScore) {
      bestScore = hDist;
      best = {
        id: 'exp_helicopter_dynamic',
        kind: 'helicopter',
        title: 'بالگرد تاکتیکی قزوین H-2',
        subtitle: `سوخت: ${Math.round(this.helicopterState.fuel)}٪`,
        actionLabel: 'سوار شدن و پرواز با بالگرد',
        distance: Math.round(hDist * 10) / 10,
      };
    }

    // Check proximity to the dynamic 4x4 truck
    const tdx = this.truckState.x - this.camera.position.x;
    const tdz = this.truckState.z - this.camera.position.z;
    const tDist = Math.hypot(tdx, tdz);
    if (tDist < 5.2 && tDist < bestScore) {
      bestScore = tDist;
      best = {
        id: 'exp_truck_dynamic',
        kind: 'truck',
        title: 'خودروی ۴×۴ اکتشافی IKIU',
        subtitle: `سوخت: ${Math.round(this.truckState.fuel)}٪`,
        actionLabel: 'سوار شدن و رانندگی',
        distance: Math.round(tDist * 10) / 10,
      };
    }

    // Check proximity to the moored Boat anywhere along river/lake/coast
    const bDist = Math.hypot(this.boatState.x - this.camera.position.x, this.boatState.z - this.camera.position.z);
    if (bDist < 6.8 && bDist < bestScore) {
      bestScore = bDist;
      best = {
        id: 'exp_boat_dynamic',
        kind: 'boat',
        title: 'قایق پیمایش رودخانه و دریاچه',
        subtitle: `سوخت: ${Math.round(this.boatState.fuel)}٪`,
        actionLabel: 'سوار شدن به قایق',
        distance: Math.round(bDist * 10) / 10,
      };
    }

    const nearNodes = this.interactableHash.queryRadius(
      this.camera.position.x,
      this.camera.position.z,
      20,
      this.nearbyInteractables
    );
    for (let i = 0; i < nearNodes.length; i++) {
      const n = nearNodes[i];
      if (n.kind === 'mineral' && n.mineralId && !this.mineralMeshes.get(n.mineralId)?.visible) {
        continue;
      }
      const dx = n.x - this.camera.position.x;
      const dy = n.y - this.camera.position.y;
      const dz = n.z - this.camera.position.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > n.maxDist) continue;
      const dot = (dx * _forward.x + dy * _forward.y + dz * _forward.z) / Math.max(0.01, dist);
      if (dot < 0.35 && dist > 3.2) continue;
      const score = dist * (1.35 - dot * 0.6);
      if (score < bestScore) {
        bestScore = score;
        const toolLabel =
          this.activeTool === 'hammer'
            ? 'نمونه‌برداری با چکش'
            : this.activeTool === 'compass'
              ? 'اندازه‌گیری امتداد و شیب'
              : this.activeTool === 'xrf'
                ? 'اسکن عنصری XRF'
                : this.activeTool === 'lens'
                  ? 'بررسی با ذره‌بین ۱۰×'
                  : this.activeTool === 'gps'
                    ? 'ثبت مختصات GPS'
                    : this.activeTool === 'soil'
                      ? 'نمونه‌برداری خاک'
                      : this.activeTool === 'sediment'
                        ? 'نمونه‌برداری رسوب آبراهه'
                        : this.activeTool === 'magnetometer'
                          ? 'ثبت مغناطیس‌سنجی / IP'
                          : 'عکاسی زمین‌شناسی';
        best = {
          id: n.id,
          kind: n.kind,
          title: n.title,
          subtitle: n.subtitle,
          actionLabel: n.kind === 'outcrop' ? toolLabel : n.actionLabel,
          distance: Math.round(dist * 10) / 10,
          outcropId: n.outcropId,
          mineralId: n.mineralId,
          drillHoleId: n.drillHoleId,
          labWorkstation: n.labWorkstation,
          locationId: n.locationId,
        };
      }
    }

    const prevId = this.currentPrompt?.id ?? '';
    const nextId = best?.id ?? '';
    const prevAction = this.currentPrompt?.actionLabel ?? '';
    const nextAction = best?.actionLabel ?? '';
    if (prevId !== nextId || prevAction !== nextAction) {
      this.currentPrompt = best;
      this.callbacks.onInteractPrompt(best);
    } else {
      this.currentPrompt = best;
    }
  }

  private updateAtmosphere(dt: number): void {
    const dayFactor = this.atmosphere.update(
      dt,
      this.elapsed,
      this.timeHours,
      this.scene,
      this.camera.position,
      this.skyUniforms,
      this.sunLight,
      this.hemiLight,
      this.fog,
      this.waterGroup
    );

    // Sync world shader uniforms for animated water ripples, wet shoreline sheen & dynamic IBL bounce
    this.worldUniforms.uTime.value = this.elapsed;
    this.worldUniforms.uSunDir.value.copy(this.skyUniforms.uSunDir.value);
    this.worldUniforms.uSunColor.value.copy(this.skyUniforms.uSunColor.value);
    this.worldUniforms.uSkyTopColor.value.copy(this.skyUniforms.uTopColor.value);
    this.worldUniforms.uSkyHorizonColor.value.copy(this.skyUniforms.uHorizonColor.value);
    this.worldUniforms.uWaterLevel.value = this.atmosphere.getWaterLevel();
    this.scene.environmentIntensity = 0.42 + dayFactor * 0.56;

    // Animate nearby IKIU university & rival faction flags (distance-culled & half-rate throttled for high FPS)
    const wind = this.atmosphere.getWindStrength(this.elapsed);
    const animateFlagsThisFrame = (this.shadowFrame % 3) === 0;
    if (animateFlagsThisFrame) {
      const cx = this.camera.position.x;
      const cz = this.camera.position.z;
      for (let i = 0; i < this.flags.length; i++) {
        const fg = this.flags[i];
        const dx = fg.group.position.x - cx;
        const dz = fg.group.position.z - cz;
        if (dx * dx + dz * dz < 95 * 95) {
          animateFlagCloth(fg, this.elapsed, wind);
        }
      }
      this.population?.animateFlags(this.elapsed, wind, cx, cz);
    }
    if (this.airport) {
      this.airport.windsock.rotation.y = Math.sin(this.elapsed * 1.4) * 0.22;
      this.airport.towerBeacon.scale.setScalar(0.85 + Math.sin(this.elapsed * 4.5) * 0.25);
    }

    // Update flying RPG-7 rockets & check terrain, entity, structure, boulder & tree impact
    for (let i = this.activeRockets.length - 1; i >= 0; i--) {
      const rk = this.activeRockets[i];
      const step = rk.speed * dt;
      const hitCheck = this.population.damageHostileRay(rk.mesh.position, rk.dir, step + 1.2, 20);
      const propHit = !hitCheck.hit
        ? this.population.findDestructibleRayHit(rk.mesh.position, rk.dir, step + 1.4)
        : null;
      const solidHit =
        !hitCheck.hit && !propHit && !this.inUndergroundMine
          ? this.chunkStreamer?.findSolidHit(rk.mesh.position, rk.dir, step + 1.4)
          : null;
      rk.mesh.position.addScaledVector(rk.dir, step);
      rk.traveled += step;
      const groundH = this.inUndergroundMine ? -80 : terrainHeightAt(rk.mesh.position.x, rk.mesh.position.z);
      if (
        hitCheck.hit ||
        propHit ||
        solidHit ||
        rk.mesh.position.y <= groundH + 0.15 ||
        rk.traveled >= rk.maxRange
      ) {
        const boomPos =
          (hitCheck.hit && hitCheck.hitPoint ? hitCheck.hitPoint.clone() : null) ??
          propHit ??
          solidHit ??
          rk.mesh.position.clone();
        this.scene.remove(rk.mesh);
        this.activeRockets.splice(i, 1);
        this.detonateExplosionAt(boomPos, 10.5, 380);
      }
    }

    // Animate expanding explosion fireballs & shockwave rings
    for (let i = this.activeExplosions.length - 1; i >= 0; i--) {
      const ex = this.activeExplosions[i];
      ex.life -= dt;
      if (ex.life <= 0) {
        this.scene.remove(ex.mesh, ex.ring);
        (ex.mesh.material as THREE.Material).dispose();
        (ex.ring.material as THREE.Material).dispose();
        this.activeExplosions.splice(i, 1);
        continue;
      }
      const p = 1 - ex.life / ex.maxLife;
      ex.mesh.scale.setScalar(0.8 + p * 7.8);
      (ex.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.88;
      ex.ring.scale.setScalar(0.9 + p * 9.5);
      (ex.ring.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.85;
    }

    // Fade active player gunfire tracer beams, impact dust/sparks, splash rings & ejected brass casings
    for (let i = this.playerTracers.length - 1; i >= 0; i--) {
      const tr = this.playerTracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.mesh);
        (tr.mesh.material as THREE.Material).dispose();
        this.playerTracers.splice(i, 1);
      }
    }
    for (let i = this.impactPuffs.length - 1; i >= 0; i--) {
      const pf = this.impactPuffs[i];
      pf.life -= dt;
      if (pf.life <= 0) {
        this.scene.remove(pf.mesh);
        (pf.mesh.material as THREE.Material).dispose();
        this.impactPuffs.splice(i, 1);
        continue;
      }
      pf.vel.y -= 9.5 * dt;
      pf.mesh.position.addScaledVector(pf.vel, dt);
      const nextScale = Math.max(0.05, pf.mesh.scale.x + pf.growRate * dt);
      pf.mesh.scale.setScalar(nextScale);
      (pf.mesh.material as THREE.MeshBasicMaterial).opacity = (pf.life / pf.maxLife) * 0.8;
    }
    for (let i = this.splashRings.length - 1; i >= 0; i--) {
      const sr = this.splashRings[i];
      sr.life -= dt;
      if (sr.life <= 0) {
        this.scene.remove(sr.mesh);
        (sr.mesh.material as THREE.Material).dispose();
        this.splashRings.splice(i, 1);
        continue;
      }
      const p = 1 - sr.life / sr.maxLife;
      sr.mesh.scale.setScalar(0.6 + p * 4.4);
      (sr.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.72;
    }
    for (let i = this.shellCasings.length - 1; i >= 0; i--) {
      const sc = this.shellCasings[i];
      sc.life -= dt;
      if (sc.life <= 0) {
        this.scene.remove(sc.mesh);
        this.shellCasings.splice(i, 1);
        continue;
      }
      sc.vel.y -= 10.5 * dt;
      sc.mesh.position.addScaledVector(sc.vel, dt);
      sc.mesh.rotation.x += dt * 18;
      sc.mesh.rotation.z += dt * 14;
    }

    if (this.waterTexture) {
      this.waterTexture.offset.y -= dt * 0.08;
    }

    // Physics for physically dropped rock specimens!
    for (let i = 0; i < this.droppedSpecimens.length; i++) {
      const ds = this.droppedSpecimens[i];
      if (ds.grounded) {
        ds.mesh.rotation.y += dt * 0.8;
        continue;
      }
      ds.vel.y -= 12.5 * dt;
      ds.mesh.position.addScaledVector(ds.vel, dt);
      const gy = this.inUndergroundMine ? -79.8 : terrainHeightAt(ds.mesh.position.x, ds.mesh.position.z) + 0.16;
      if (ds.mesh.position.y <= gy) {
        ds.mesh.position.y = gy;
        ds.grounded = true;
        const node = this.interactables.find((n) => n.id === ds.id);
        if (node) {
          this.interactableHash.remove(node);
          node.x = ds.mesh.position.x;
          node.y = ds.mesh.position.y;
          node.z = ds.mesh.position.z;
          this.interactableHash.insert(node);
        }
      }
    }

    for (let i = 0; i < this.steamParticles.length; i++) {
      const sp = this.steamParticles[i];
      const life = (this.elapsed * 0.35 + sp.phase) % 1;
      sp.mesh.position.set(
        sp.baseX + Math.sin(this.elapsed + sp.phase) * 0.8 + life * 2.2,
        sp.baseY + life * 6.5,
        sp.baseZ + life * 0.8
      );
      sp.mesh.scale.setScalar(0.6 + life * 1.8);
    }

    for (let i = this.chipParticles.length - 1; i >= 0; i--) {
      const cp = this.chipParticles[i];
      cp.life -= dt;
      if (cp.life <= 0) {
        this.scene.remove(cp.mesh);
        this.chipParticles.splice(i, 1);
        continue;
      }
      cp.vel.y -= 11.5 * dt;
      cp.mesh.position.addScaledVector(cp.vel, dt);
      cp.mesh.rotation.x += dt * 7;
      cp.mesh.rotation.y += dt * 5;
    }
  }

  /** Compute upright level-horizon orbit view around IKIU Base Camp without leaving Euler roll! */
  private updateMenuCamera(): void {
    const ang = this.elapsed * 0.095 + 0.58;
    const cx = -3 + Math.sin(ang) * 24;
    const cz = 18 + Math.cos(ang) * 22;
    const cy = Math.max(terrainHeightAt(cx, cz) + 5.8, 9.5);
    const tx = 1.5;
    const ty = 5.4;
    const tz = 17;

    this.camera.position.set(cx, cy, cz);
    const dx = tx - cx;
    const dy = ty - cy;
    const dz = tz - cz;
    const horiz = Math.hypot(dx, dz);
    const yaw = Math.atan2(-dx, -dz);
    const pitch = Math.atan2(dy, horiz);
    this.applyCameraOrientation(yaw, pitch);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTimeMs) / 1000));
    this.lastTimeMs = now;
    this.elapsed += dt;

    this.fpsSamples++;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.5) {
      this.lastFps = Math.round(this.fpsSamples / this.fpsAccum);
      this.fpsSamples = 0;
      this.fpsAccum = 0;
    }

    if (this.mode === 'menu') {
      this.updateMenuCamera();
    } else if (this.mode === 'playing') {
      this.updatePlayer(dt);
    }

    this.updateAtmosphere(dt);
    if (!this.isSoftwareGl) {
      this.shadowFrame++;
      if ((this.shadowFrame % 3) === 0) {
        this.renderer.shadowMap.needsUpdate = true;
      }
    }
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mouseup', this.handleMouseUp);

    const dom = this.renderer.domElement;
    dom.removeEventListener('mousedown', this.handleMouseDown);
    dom.removeEventListener('contextmenu', this.handleContextMenu);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material?.dispose();
        }
      }
    });

    this.sharedChipGeo.dispose();
    this.sharedChipMat.dispose();
    this.sharedShellGeo.dispose();
    this.sharedShellMat.dispose();
    this.sharedTracerGeo.dispose();
    this.sharedHeavyTracerGeo.dispose();
    this.sharedImpactGeo.dispose();
    this.sharedSplashRingGeo.dispose();
    this.sharedExplosionGeo.dispose();
    this.sharedExplosionRingGeo.dispose();
    this.outdoorEnvMap?.dispose();
    this.obstacleHash.clear();
    this.interactableHash.clear();
    this.population?.dispose();
    this.atmosphere?.dispose();
    this.chunkStreamer?.dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
