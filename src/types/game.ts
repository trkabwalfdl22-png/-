export type GamePhase = 'menu' | 'playing' | 'paused';

export type OverlayPanel =
  | 'none'
  | 'backpack'
  | 'inventory'
  | 'map'
  | 'notebook'
  | 'lab'
  | 'missions'
  | 'settings'
  | 'about'
  | 'credits'
  | 'save_load'
  | 'vehicles'
  | 'geophysics'
  | 'drilling'
  | 'mining'
  | 'report'
  | 'companies'
  | 'events'
  | 'character'
  | 'shop'
  | 'museum';

export type ToolId =
  | 'hammer'
  | 'compass'
  | 'gps'
  | 'xrf'
  | 'lens'
  | 'soil'
  | 'sediment'
  | 'magnetometer'
  | 'camera';

export type ControlMode = 'foot' | 'truck' | 'boat' | 'drone' | 'airplane' | 'helicopter';

export type VehicleKind = 'truck' | 'boat' | 'drone' | 'airplane' | 'helicopter';

export type VehicleCategory = 'ground' | 'aircraft' | 'helicopter' | 'watercraft' | 'drone';

export type WeaponId = 'pistol' | 'carbine' | 'scattergun' | 'pulse' | 'rpg';

export interface WeaponInventoryItem {
  id: WeaponId;
  unlocked: boolean;
  magAmmo: number;
  reserveAmmo: number;
}

export type FactionId = 'red_talon' | 'goldveil' | 'iron_dune' | 'cobalt_warden';

export interface RadarEntity {
  id: string;
  kind:
    | 'mineral'
    | 'gem'
    | 'settlement'
    | 'airport'
    | 'helipad'
    | 'aircraft'
    | 'helicopter'
    | 'truck'
    | 'boat'
    | 'camp'
    | 'enemy'
    | 'loot'
    | 'dinosaur'
    | 'mission';
  x: number;
  z: number;
  label?: string;
  color?: string;
  hostileState?: 'patrol' | 'suspicious' | 'alert' | 'search';
}

export type WeatherType = 'clear' | 'overcast' | 'rain' | 'storm' | 'dust';

export interface WorldWeatherState {
  condition: WeatherType;
  windSpeedMs: number;
  windDirDeg: number;
  visibilityM: number;
  rainIntensity: number;      // 0..1
  waterLevelOffsetM: number;  // 0..+1.8 during flash floods
  temperatureOffsetC: number;
}

export interface WorldEventRecord {
  id: string;
  type:
    | 'storm'
    | 'flash_flood'
    | 'landslide'
    | 'vehicle_breakdown'
    | 'competitor_discovery'
    | 'abandoned_camp'
    | 'rare_exposure'
    | 'emergency_supply'
    | 'road_blocked'
    | 'contract_opportunity';
  title: string;
  description: string;
  region: GeologicalRegionId;
  x: number;
  z: number;
  radius: number;
  active: boolean;
  startedAtDay: number;
  expiresAtDay: number;
  resolved: boolean;
}

export interface CompetitorCompany {
  id: string;
  name: string;
  shortCode: string;
  colorHex: string;
  headquartersRegion: GeologicalRegionId;
  fundsUsd: number;
  reputation: number; // 0..100
  discoveredZones: string[];
  activeSites: Array<{ x: number; z: number; kind: 'survey' | 'drill' | 'mine'; label: string }>;
  contractsWon: number;
  lastActionNote: string;
}

export interface NpcAgentState {
  id: string;
  name: string;
  role:
    | 'geologist'
    | 'mining_engineer'
    | 'exploration_manager'
    | 'miner'
    | 'driver'
    | 'pilot'
    | 'scientist'
    | 'resident'
    | 'shopkeeper'
    | 'airport_staff'
    | 'prospector';
  roleLabel: string;
  companyId: string | null;
  region: GeologicalRegionId;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  yaw: number;
  activity: string;
}

export type MineralRarity = 'معمولی' | 'نامعمول' | 'نادر' | 'حماسی' | 'افسانه‌ای';

export interface MineralResources {
  silicate: number;
  copper: number;
  iron: number;
  sulfur: number;
  gold: number;
}

export type CharacterPresetId = 'char_kian' | 'char_mahsa' | 'char_arash' | 'char_sara';
export type OutfitStyle = 'exploration' | 'casual' | 'specialized';
export type HairStyleId = 'short_classic' | 'ponytail' | 'wavy' | 'helmet_visor';

export interface CharacterCustomization {
  presetId: CharacterPresetId;
  displayName: string;
  outfitStyle: OutfitStyle;
  hairStyle: HairStyleId;
  outfitColorHex: string;
  accentColorHex: string;
  skinToneHex: string;
  heightScale: number;
  shoulderScale: number;
  showBackpack: boolean;
  showHelmet: boolean;
}

export type WeaponSkinId = 'desert_tan' | 'ikiu_teal' | 'obsidian_gold' | 'crimson_ops';

export interface EquipmentLoadout {
  hammerTier: 1 | 2 | 3;
  scannerTier: 1 | 2 | 3;
  armorTier: 1 | 2 | 3;
  pulseBlasterTier: 0 | 1 | 2 | 3;
  backpackTier: 1 | 2 | 3;
  activeWeaponSkin: WeaponSkinId;
}

export interface PlayerProgression {
  level: number;
  xp: number;
  unlockedOutfitIds: string[];
  museumShowcaseIds: string[];
  refinedMineralIds: string[];
  defeatedHostilesCount: number;
  clearedDepotIds: string[];
  capturedCampIds?: string[];
}

export interface RewardEvent {
  id: string;
  title: string;
  subtitle: string;
  credits?: number;
  rareGems?: number;
  xp?: number;
  resources?: Partial<MineralResources>;
  unlockedItemLabel?: string;
}

export type LabWorkstationId =
  | 'registration'
  | 'prep'
  | 'microscope'
  | 'xrf'
  | 'interpretation'
  | 'storage';

export type GeologicalRegionId =
  | 'camp'
  | 'mountain'
  | 'volcanic'
  | 'river'
  | 'lake'
  | 'desert'
  | 'plateau'
  | 'forest'
  | 'coast'
  | 'adit'
  | 'active_mine'
  | 'settlement'
  | 'research_station'
  | 'underground'
  | 'highland'
  | 'airfield';

export interface MapWaypoint {
  id: string;
  name: string;
  note: string;
  gps: GPSCoord;
  createdAtDay: number;
  createdAtTime: string;
  kind: 'waypoint' | 'mineral' | 'structure' | 'camp';
}

export interface WorldLocation {
  id: string;
  name: string;
  region: GeologicalRegionId;
  category: 'پایگاه' | 'سکونتگاه' | 'معدن' | 'پژوهشی' | 'ژئولوژی' | 'آبی' | 'زیرزمینی' | 'فرودگاه';
  x: number;
  z: number;
  discoverRadius: number;
  description: string;
  initiallyDiscovered?: boolean;
  hasFlag?: boolean;
}

export interface PendingSpecimenLabel {
  tempId: string;
  outcropId: string;
  outcropCode: string;
  outcropName: string;
  category: SampleCategory;
  rockName: string;
  lithology: LithologyClass;
  region: GeologicalRegionId;
  gps: GPSCoord;
  description: string;
  mineralId?: string;
  estimatedValueUsd?: number;
  assay?: ElementalAssay;
  minerals?: MineralComponent[];
  petrographyReport?: string;
  magneticSusceptibility?: number;
  defaultLabel: string;
  formula?: string;
  hardnessMohs?: number;
  luster?: string;
  streak?: string;
  era?: string;
  colorHex?: number;
  accentHex?: number;
  crystalHabit?: string;
  specimenShape?: 'crystal' | 'rock' | 'ore' | 'fossil';
  formationEnv?: string;
  dinosaurSpecies?: string;
  dinosaurEra?: string;
}

export type SampleCategory =
  | 'سنگ'
  | 'کانسنگ'
  | 'دگرسانی'
  | 'رسوب آبراهه‌ای'
  | 'خاک'
  | 'کانی'
  | 'مغزه حفاری'
  | 'فسیل';

export type LithologyClass = 'آذرین' | 'دگرگونی' | 'رسوبی' | 'گرمابی' | 'آبرفتی';

export type SamplePrepStage = 'raw' | 'crushed' | 'thin_section';

export interface GPSCoord {
  lat: string;
  lon: string;
  elev: number;
  x: number;
  z: number;
}

export interface ElementalAssay {
  cuPct: number;      // Copper %
  fePct: number;      // Iron %
  auPpm: number;      // Gold g/t (ppm)
  agPpm: number;      // Silver g/t
  pbPct: number;      // Lead %
  znPct: number;      // Zinc %
  moPpm: number;      // Molybdenum ppm
  sio2Pct: number;    // Silica %
  asPpm: number;      // Arsenic pathfinder ppm
}

export interface MineralComponent {
  name: string;
  percent: number;
  formula: string;
}

export interface MineralDefinition {
  id: string;
  name: string;
  formula: string;
  group: 'سولفید' | 'اکسید' | 'کربنات' | 'سیلیکات' | 'عنصر آزاد' | 'هالید / سولفات';
  colorHex: number;
  accentHex: number;
  crystalHabit: 'مکعبی' | 'منشوری شش‌ضلعی' | 'خوشه‌ای' | 'توده‌ای' | 'ورقه‌ای' | 'دوازده‌وجهی';
  hardnessMohs: number;
  luster: string;
  streak: string;
  magnetic: 'غیرمغناطیسی' | 'ضعیف' | 'قوی';
  marketValueUsd: number;
  rarity: MineralRarity;
  gemReward: number;
  resourceKey: keyof MineralResources;
  resourceAmount: number;
  habitatHint: string;
  diagnosticNote: string;
  hostRegion: GeologicalRegionId;
  x: number;
  z: number;
}

export interface OutcropDefinition {
  id: string;
  code: string;
  name: string;
  region: GeologicalRegionId;
  x: number;
  z: number;
  radius: number;
  height: number;
  rockName: string;
  lithology: LithologyClass;
  sampleCategory: SampleCategory;
  colorHex: number;
  accentHex: number;
  roughness: number;
  metalness: number;
  grainSize: string;
  texture: string;
  alteration: string;
  mineralizationHint: string;
  strikeDeg: number;
  dipDeg: number;
  dipDirection: string;
  faultZone: boolean;
  geochem: ElementalAssay;
  minerals: MineralComponent[];
  fieldDescription: string;
  petrographyNote: string;
  economicRating: 'زمینه منطقه‌ای' | 'آنومالی ضعیف' | 'آنومالی متوسط' | 'هدف عیار بالا';
}

export interface CollectedSample {
  id: string;              // e.g., GF-001
  outcropId: string;
  outcropCode: string;
  outcropName: string;
  category: SampleCategory;
  rockName: string;
  lithology: LithologyClass;
  region: GeologicalRegionId;
  gps: GPSCoord;
  collectedAtDay: number;
  collectedAtTime: string;
  description: string;
  playerNote: string;
  inspectedWithLens: boolean;
  xrfScanned: boolean;
  labAnalyzed: boolean;
  prepStage?: SamplePrepStage;
  magneticTestDone?: boolean;
  magneticSusceptibility?: number; // SI * 10^-3
  microscopeInspected?: boolean;
  mineralId?: string;
  sold?: boolean;
  estimatedValueUsd?: number;
  assay?: ElementalAssay;
  minerals?: MineralComponent[];
  petrographyReport?: string;
  economicClass?: string;
  registeredInLab?: boolean;
  customLabel?: string;
  formula?: string;
  hardnessMohs?: number;
  luster?: string;
  streak?: string;
  era?: string;
  colorHex?: number;
  accentHex?: number;
  crystalHabit?: string;
  specimenShape?: 'crystal' | 'rock' | 'ore' | 'fossil';
  formationEnv?: string;
  dinosaurSpecies?: string;
  dinosaurEra?: string;
}

export interface StructuralMeasurement {
  id: string;
  outcropId: string;
  outcropCode: string;
  rockName: string;
  strikeDeg: number;
  dipDeg: number;
  dipDirection: string;
  featureType: 'لایه‌بندی' | 'برگوارگی' | 'رگه کوارتز' | 'صفحه گسل' | 'دسته درزه';
  gps: GPSCoord;
  recordedAtDay: number;
  recordedAtTime: string;
}

export interface XRFReading {
  id: string;
  outcropId: string;
  outcropCode: string;
  rockName: string;
  elements: ElementalAssay;
  anomalySummary: string;
  recordedAtDay: number;
  recordedAtTime: string;
}

export interface GeophysicalReading {
  id: string;
  x: number;
  z: number;
  gps: GPSCoord;
  region: GeologicalRegionId;
  magNt: number;               // Total magnetic anomaly (nT)
  resistivityOhmM: number;     // Apparent resistivity (Ohm-m)
  ipChargeabilityMs: number;   // Induced polarization (mV/V or ms)
  interpretation: string;
  surveyMethod: 'مغناطیس‌سنجی' | 'مقاومت الکتریکی و IP' | 'پایش هوایی پهپاد';
  recordedAtDay: number;
  recordedAtTime: string;
}

export interface FieldPhoto {
  id: string;
  title: string;
  dataUrl: string;
  region: GeologicalRegionId;
  gps: GPSCoord;
  day: number;
  time: string;
  note: string;
}

export interface CoreInterval {
  fromM: number;
  toM: number;
  lithology: string;
  colorHex: string;
  alteration: string;
  cuPct: number;
  auPpm: number;
  mineralized: boolean;
}

export interface DrillHole {
  id: string;
  code: string;
  name: string;
  x: number;
  z: number;
  gps: GPSCoord;
  depthM: number;
  azimuthDeg: number;
  dipDeg: number;
  costUsd: number;
  completedAtDay: number;
  intervals: CoreInterval[];
  avgCuPct: number;
  avgAuPpm: number;
  estimatedTons: number;
  economicStatus: 'غیراقتصادی' | 'حاشیه‌ای' | 'ذخیره قابل استخراج';
  logged: boolean;
}

export interface MineEquipmentState {
  excavator: boolean;
  bulldozer: boolean;
  haulTruck: boolean;
  processor: boolean;
}

export interface MineProject {
  active: boolean;
  drillHoleId: string | null;
  siteName: string;
  oreGradeCuPct: number;
  oreGradeAuPpm: number;
  oreStockpileTons: number;
  concentrateTons: number;
  totalExcavatedTons: number;
  totalSoldUsd: number;
  totalExpensesUsd: number;
  equipment: MineEquipmentState;
}

export interface FleetVehicleState {
  id: VehicleKind;
  name: string;
  category?: VehicleCategory;
  unlocked: boolean;
  unlockCostUsd: number;
  fuelPct: number;       // 0..100 (battery for drone)
  healthPct: number;     // 0..100
  cargoCount: number;
  x: number;
  z: number;
  yaw?: number;
  engineOn?: boolean;
}

export interface NotebookEntry {
  id: string;
  day: number;
  time: string;
  title: string;
  category: 'مشاهده' | 'ساختاری' | 'ژئوشیمی' | 'آزمایشگاه' | 'مأموریت' | 'پایگاه' | 'ژئوفیزیک' | 'حفاری' | 'معدن' | 'رویداد' | 'رقبا';
  content: string;
  outcropCode?: string;
}

export interface SupplyItem {
  id: string;
  name: string;
  category: 'بقا' | 'تجهیزات صحرایی' | 'مصرفی' | 'مدارک';
  quantity: number;
  unit: string;
  description: string;
  effect?: {
    hydration?: number;
    hunger?: number;
    energy?: number;
    health?: number;
  };
}

export interface MissionObjective {
  id: string;
  label: string;
  current: number;
  target: number;
  completed: boolean;
  optional?: boolean;
}

export type MissionCategory =
  | 'story'
  | 'exploration'
  | 'rescue'
  | 'recovery'
  | 'research'
  | 'mining'
  | 'competitor'
  | 'emergency'
  | 'discovery';

export interface Mission {
  id: string;
  stage: number;
  category?: MissionCategory;
  title: string;
  summary: string;
  rewardFunds: number;
  rewardReputation?: number;
  completed: boolean;
  failed?: boolean;
  accepted?: boolean;
  objectives: MissionObjective[];
  outcomeNote?: string;
}

export interface SurvivalStats {
  health: number;
  energy: number;
  hydration: number;
  hunger: number;
  tempC: number;
  exposure: number;
}

export interface PlayerSnapshot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  headingDeg: number;
  region: GeologicalRegionId;
  gps: GPSCoord;
  crouching: boolean;
  sprinting: boolean;
  speed: number;
  controlMode: ControlMode;
  vehicleSpeedKmh: number;
  vehicleFuelPct: number;
  vehicleEngineOn: boolean;
  droneAltitudeM: number;
  aircraftAltitudeM: number;
  aircraftThrottlePct: number;
  truckPos: { x: number; z: number };
  boatPos: { x: number; z: number };
  airplanePos: { x: number; z: number };
  helicopterPos: { x: number; z: number };
  weather: WeatherType;
  nearbyHostileAlert?: 'calm' | 'suspicious' | 'alert';
  combatMode: boolean;
  activeWeapon: WeaponId;
  weaponMagAmmo: number;
  weaponMagSize: number;
  weaponReserveAmmo: number;
  weaponReloading: boolean;
  weaponAiming: boolean;
  targetedEntity: {
    id: string;
    name: string;
    subtitle: string;
    era?: string;
    hp: number;
    maxHp: number;
    isDinosaur: boolean;
    hostile: boolean;
  } | null;
  radarEntities: RadarEntity[];
}

export interface InteractionPrompt {
  id: string;
  kind:
    | 'outcrop'
    | 'mineral'
    | 'specimen_pickup'
    | 'lab'
    | 'lab_station'
    | 'tent'
    | 'flag'
    | 'truck'
    | 'boat'
    | 'aircraft'
    | 'helicopter'
    | 'garage'
    | 'fuel_station'
    | 'dock'
    | 'adit'
    | 'underground_portal'
    | 'station'
    | 'drill_rig'
    | 'landmark'
    | 'npc'
    | 'contract_board'
    | 'event_site'
    | 'shop'
    | 'guarded_crate'
    | 'faction_flag'
    | 'ammo_crate'
    | 'dino_fossil';
  title: string;
  subtitle: string;
  actionLabel: string;
  distance: number;
  outcropId?: string;
  mineralId?: string;
  drillHoleId?: string;
  labWorkstation?: LabWorkstationId;
  locationId?: string;
  vehicleLabel?: string;
  npcId?: string;
  eventId?: string;
  campId?: string;
  fossilSpeciesId?: string;
  x?: number;
  z?: number;
}

export interface GameSettings {
  mouseSensitivity: number;
  invertY: boolean;
  masterVolume: number;
  muted: boolean;
  graphicsQuality: 'balanced' | 'high';
  daySpeedMultiplier: number;
}

export interface ExpeditionSave {
  version: number;
  savedAt: string;
  slotName: string;
  player: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
  };
  day: number;
  timeHours: number;
  fundsUsd: number;
  rareGems: number;
  mineralResources: MineralResources;
  reputation: number;
  character: CharacterCustomization;
  equipmentLoadout: EquipmentLoadout;
  activeWeapon: WeaponId;
  combatMode: boolean;
  weapons: Record<WeaponId, WeaponInventoryItem>;
  progression: PlayerProgression;
  survival: SurvivalStats;
  activeTool: ToolId;
  samples: CollectedSample[];
  measurements: StructuralMeasurement[];
  xrfReadings: XRFReading[];
  geophysicsReadings: GeophysicalReading[];
  fieldPhotos: FieldPhoto[];
  discoveredMineralIds: string[];
  discoveredLocationIds: string[];
  waypoints: MapWaypoint[];
  drillHoles: DrillHole[];
  mine: MineProject;
  fleet: Record<VehicleKind, FleetVehicleState>;
  notebook: NotebookEntry[];
  inspectedOutcropIds: string[];
  visitedRegions: GeologicalRegionId[];
  visitedCampFacilityIds: string[];
  supplies: SupplyItem[];
  missions: Mission[];
  weather: WorldWeatherState;
  worldEvents: WorldEventRecord[];
  competitors: CompetitorCompany[];
  npcs: NpcAgentState[];
  settings: GameSettings;
}

export interface EngineCallbacks {
  onInteractPrompt: (prompt: InteractionPrompt | null) => void;
  onActionResult: (message: string, tone?: 'info' | 'success' | 'warn') => void;
  onTriggerInteract: (target: InteractionPrompt, tool: ToolId) => void;
  onHudTick: (player: PlayerSnapshot, fps: number) => void;
  onModeChanged?: (mode: ControlMode) => void;
  onVehicleTick?: (kind: VehicleKind, fuelPct: number, healthPct: number, x: number, z: number, yaw?: number, engineOn?: boolean) => void;
  onDiscoverLocation?: (loc: WorldLocation) => void;
  onPlayerDamaged?: (amount: number, sourceLabel: string) => void;
  onHostileStunned?: (npcId: string, name: string) => void;
  onWeaponStateTick?: (weaponId: WeaponId, magAmmo: number, reserveAmmo: number) => void;
  onEnemyDefeated?: (
    npcId: string,
    name: string,
    factionId: FactionId,
    rewardCredits: number,
    rewardAmmo: number,
    meta?: { isCivilian?: boolean; isDinosaur?: boolean; era?: string; plunderCampId?: string }
  ) => void;
  onHitMarker?: (killed: boolean) => void;
  onCombatModeChanged?: (combatMode: boolean, weaponId: WeaponId) => void;
}
