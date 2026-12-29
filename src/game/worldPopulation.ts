import * as THREE from 'three';
import { animateFlagCloth, type AnimatedFlag } from './assets';
import { animateHumanRig, createHumanRig, type ArticulatedHumanRig } from './characterMesh';
import { DINOSAUR_SPECIES, type DinosaurSpeciesDef } from '../data/geology';
import {
  createDinosaurFossilMesh,
  createDinosaurMesh,
  createExplosiveBarrelMesh,
  createFactionAnimatedFlag,
  FACTION_PALETTE,
  type ArticulatedDinosaurRig,
} from './combatAndAir';
import { AIRPORT_POS, COBALT_CAMP_POS, terrainHeightAt } from './terrain';
import type { ProceduralTextures } from './textures';
import type { FactionId, GeologicalRegionId, InteractionPrompt, RadarEntity } from '../types/game';

export type GuardAlertState = 'patrol' | 'suspicious' | 'alert' | 'search' | 'stunned' | 'dead';

export interface FactionCampMeta {
  id: string;
  factionId: FactionId;
  name: string;
  region: GeologicalRegionId;
  x: number;
  z: number;
  guardCount: number;
  rewardCredits: number;
  rewardGems: number;
  depotTitle: string;
}

export const FACTION_CAMPS: FactionCampMeta[] = [
  {
    id: 'camp_red_talon',
    factionId: 'red_talon',
    name: 'پایگاه سندیکای عقاب سرخ',
    region: 'adit',
    x: 342,
    z: -268,
    guardCount: 8,
    rewardCredits: 2400,
    rewardGems: 2,
    depotTitle: 'صندوق محرمانه کانی‌های نادر عقاب سرخ',
  },
  {
    id: 'camp_goldveil',
    factionId: 'goldveil',
    name: 'اردوگاه کارتل نقاب طلایی',
    region: 'mountain',
    x: -472,
    z: 192,
    guardCount: 9,
    rewardCredits: 3600,
    rewardGems: 4,
    depotTitle: 'گاوصندوق ذخیره طلای کارتل نقاب طلایی',
  },
  {
    id: 'camp_iron_dune',
    factionId: 'iron_dune',
    name: 'دژ گارد آهنین کویر',
    region: 'desert',
    x: 478,
    z: 274,
    guardCount: 8,
    rewardCredits: 2900,
    rewardGems: 3,
    depotTitle: 'محموله زرهی انبار بیابانی گارد آهنین',
  },
  {
    id: 'camp_cobalt_warden',
    factionId: 'cobalt_warden',
    name: 'پایگاه نگهبانان کبالت',
    region: 'plateau',
    x: COBALT_CAMP_POS.x,
    z: COBALT_CAMP_POS.z,
    guardCount: 7,
    rewardCredits: 4100,
    rewardGems: 5,
    depotTitle: 'محفظه استخراج زمرد و کبالت فلات جنوبی',
  },
  {
    id: 'camp_east_outpost',
    factionId: 'red_talon',
    name: 'پاسگاه پیش‌قراول عقاب سرخ',
    region: 'desert',
    x: 185,
    z: 75,
    guardCount: 5,
    rewardCredits: 1800,
    rewardGems: 2,
    depotTitle: 'جعبه تجهیزات پاسگاه شرق دریاچه',
  },
  {
    id: 'camp_south_forest',
    factionId: 'cobalt_warden',
    name: 'کمپ کمین جنگل جنوب',
    region: 'plateau',
    x: -125,
    z: 215,
    guardCount: 5,
    rewardCredits: 1950,
    rewardGems: 2,
    depotTitle: 'محموله کانی‌های کمین‌گاه جنوب',
  },
  {
    id: 'camp_sw_mesa',
    factionId: 'goldveil',
    name: 'پاسگاه تپه طلایی جنوب‌غرب',
    region: 'mountain',
    x: -265,
    z: 225,
    guardCount: 5,
    rewardCredits: 2200,
    rewardGems: 3,
    depotTitle: 'صندوق نقشه و طلای تپه جنوب‌غرب',
  },
  {
    id: 'camp_east_ridge',
    factionId: 'iron_dune',
    name: 'ایستگاه دیده‌بانی خط‌الراس شرق',
    region: 'desert',
    x: 390,
    z: -35,
    guardCount: 5,
    rewardCredits: 2100,
    rewardGems: 2,
    depotTitle: 'محموله تدارکاتی خط‌الراس شرق',
  },
  {
    id: 'camp_se_badlands',
    factionId: 'iron_dune',
    name: 'اردوگاه شنی جنوب‌شرق',
    region: 'desert',
    x: 335,
    z: 465,
    guardCount: 5,
    rewardCredits: 2500,
    rewardGems: 3,
    depotTitle: 'صندوق ذخیره گارد جنوب‌شرق',
  },
  {
    id: 'camp_north_pass',
    factionId: 'red_talon',
    name: 'دژ گردنه شمالی',
    region: 'adit',
    x: -135,
    z: -245,
    guardCount: 5,
    rewardCredits: 2600,
    rewardGems: 3,
    depotTitle: 'گاوصندوق گردنه کوهستانی شمال',
  },
  {
    id: 'camp_far_west',
    factionId: 'goldveil',
    name: 'پایگاه دوردست غرب',
    region: 'mountain',
    x: -620,
    z: -45,
    guardCount: 5,
    rewardCredits: 3200,
    rewardGems: 4,
    depotTitle: 'محفظه کانی‌های کمیاب غرب',
  },
  {
    id: 'camp_nw_steppe',
    factionId: 'cobalt_warden',
    name: 'پاسگاه ارتفاعات شمال‌غرب',
    region: 'mountain',
    x: -535,
    z: -265,
    guardCount: 5,
    rewardCredits: 3400,
    rewardGems: 4,
    depotTitle: 'صندوق زرهی ارتفاعات شمال‌غرب',
  },
];

export interface ClimbableLadder {
  id: string;
  x: number;
  z: number;
  baseY: number;
  topY: number;
  deckX: number;
  deckZ: number;
  deckHalfSize: number;
  normalX: number;
  normalZ: number;
}

// Preserves legacy depot IDs for backward save compatibility + adds new Cobalt stronghold + 4 ammo crates
const LEGACY_DEPOT_IDS: Record<string, string> = {
  camp_red_talon: 'depot_east_abandoned',
  camp_goldveil: 'depot_west_quartz',
  camp_iron_dune: 'depot_desert_basin',
  camp_cobalt_warden: 'depot_cobalt_stronghold',
};

export interface WorldNpcEntity {
  id: string;
  name: string;
  roleLabel: string;
  dialogue: string;
  hostile: boolean;
  factionId?: FactionId;
  campId?: string;
  region: GeologicalRegionId;
  rig: ArticulatedHumanRig;
  waypoints: Array<{ x: number; z: number }>;
  wpIdx: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  alertState: GuardAlertState;
  alertTimer: number;
  stunTimer: number;
  respawnTimer: number;
  attackCooldown: number;
  homeX: number;
  homeZ: number;
  lastKnownX: number;
  lastKnownZ: number;
  hp: number;
  maxHp: number;
  hitFlashTimer: number;
  fleeTimer?: number;
  statusMesh?: THREE.Mesh;
  hpBarBg?: THREE.Mesh;
  hpBarFill?: THREE.Mesh;
}

export interface WorldDinosaurEntity {
  id: string;
  spec: DinosaurSpeciesDef;
  campId: string;
  factionId: FactionId;
  rig: ArticulatedDinosaurRig;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  attackCooldown: number;
  hitFlashTimer: number;
  patrolAngle: number;
}

export interface WorldFossilPickup {
  id: string;
  spec: DinosaurSpeciesDef;
  x: number;
  z: number;
  mesh: THREE.Group;
  collected: boolean;
}

export interface ExplosiveBarrelEntity {
  id: string;
  campId: string;
  x: number;
  z: number;
  mesh: THREE.Group;
  intact: boolean;
  respawnTimer: number;
}

export interface GuardedDepotDef {
  id: string;
  campId: string;
  factionId: FactionId;
  kind: 'guarded_crate' | 'ammo_crate';
  title: string;
  region: GeologicalRegionId;
  x: number;
  z: number;
  rewardCredits: number;
  rewardGems: number;
  rewardAmmo: number;
  crateMesh: THREE.Group;
  collected: boolean;
}

export interface PulseWaveEffect {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface EnemyTracer {
  mesh: THREE.Mesh;
  life: number;
}

export interface RayDamageResult {
  hit: boolean;
  killed: boolean;
  headshot: boolean;
  npcId?: string;
  npcName?: string;
  factionId?: FactionId;
  isCivilian?: boolean;
  isDinosaur?: boolean;
  dinosaurEra?: string;
  armoredDeflect?: boolean;
  barrelDetonatedAt?: THREE.Vector3;
  rewardCredits?: number;
  rewardAmmo?: number;
  hitPoint?: THREE.Vector3;
}

export interface BlastKillEntity {
  id: string;
  name: string;
  factionId: FactionId;
  rewardCredits: number;
  rewardAmmo: number;
  isCivilian?: boolean;
  isDinosaur?: boolean;
  era?: string;
  plunderCampId?: string;
}

interface AlliedSoldierEntity {
  id: string;
  name: string;
  rig: ArticulatedHumanRig;
  x: number;
  z: number;
  yaw: number;
  slotAngle: number;
  slotRadius: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  attackCooldown: number;
  statusMesh: THREE.Mesh;
}

export class WorldPopulationManager {
  private scene: THREE.Scene;
  private textures: ProceduralTextures;
  private npcs: WorldNpcEntity[] = [];
  private allies: AlliedSoldierEntity[] = [];
  private dinosaurs: WorldDinosaurEntity[] = [];
  private fossils: WorldFossilPickup[] = [];
  private barrels: ExplosiveBarrelEntity[] = [];
  private depots: GuardedDepotDef[] = [];
  private pulseWaves: PulseWaveEffect[] = [];
  private enemyTracers: EnemyTracer[] = [];
  private factionFlags: AnimatedFlag[] = [];
  private campFlagEntries = new Map<
    string,
    {
      flag: AnimatedFlag;
      finial: THREE.Mesh | null;
      captured: boolean;
      targetTopY: number;
      hoistStartElapsed: number | null;
    }
  >();
  private capturedCampIds = new Set<string>();
  private obstacles: Array<{ x: number; z: number; r: number }> = [];
  private ladders: ClimbableLadder[] = [];
  private campGroups: Array<{ group: THREE.Group; x: number; z: number }> = [];
  private destructibleProps: Array<{
    id: string;
    campId: string;
    mesh: THREE.Object3D;
    x: number;
    y: number;
    z: number;
    r: number;
    destroyed: boolean;
    ladderId?: string;
    obstacleRef?: { x: number; z: number; r: number };
  }> = [];

  constructor(scene: THREE.Scene, textures: ProceduralTextures) {
    this.scene = scene;
    this.textures = textures;
    this.spawnPeacefulNpcs();
    this.spawnFactionCamps();
    this.spawnAlliedSquad();
  }

  private spawnAlliedSquad(): void {
    // 4 armed friendly teammates who follow player everywhere with respectful tactical spacing (7.5m-10.5m)
    const slots = [
      { name: 'یار تیم ۱ (کماندو)', angle: -2.45, radius: 8.6 },
      { name: 'یار تیم ۲ (تک‌تیرانداز)', angle: 2.45, radius: 8.8 },
      { name: 'یار تیم ۳ (پشتیبان)', angle: -1.78, radius: 10.2 },
      { name: 'یار تیم ۴ (حمله)', angle: 1.78, radius: 10.4 },
    ];
    slots.forEach((slot, idx) => {
      const startX = Math.sin(slot.angle) * slot.radius;
      const startZ = 21 + Math.cos(slot.angle) * slot.radius;
      const rig = createHumanRig({
        outfitColorHex: '#1f3f52',
        accentColorHex: '#e0a854',
        hairStyle: 'helmet_visor',
        outfitStyle: 'specialized',
        showHelmet: true,
        showBackpack: true,
        securityBadge: true,
      });
      this.attachGuardWeaponMesh(rig, '#e0a854');
      rig.root.position.set(startX, terrainHeightAt(startX, startZ), startZ);

      const statusMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x38d9a9 })
      );
      statusMesh.position.y = 2.12;
      rig.root.add(statusMesh);
      this.scene.add(rig.root);

      this.allies.push({
        id: `ally_squad_${idx}`,
        name: slot.name,
        rig,
        x: startX,
        z: startZ,
        yaw: 0,
        slotAngle: slot.angle,
        slotRadius: slot.radius,
        hp: 160,
        maxHp: 160,
        alive: true,
        respawnTimer: 0,
        attackCooldown: 0.35 + idx * 0.22,
        statusMesh,
      });
    });
  }

  getObstacles(): Array<{ x: number; z: number; r: number }> {
    return this.obstacles;
  }

  getLadders(): ClimbableLadder[] {
    return this.ladders;
  }

  private attachGuardWeaponMesh(rig: ArticulatedHumanRig, accentHex: string): void {
    const gun = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: 0x20252b, roughness: 0.4, metalness: 0.8 });
    const grip = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.5 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.075, 0.46), metal);
    body.position.set(0, -0.34, 0.2);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.28, 6), metal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, -0.33, 0.52);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.14), grip);
    stock.position.set(0, -0.35, -0.05);
    gun.add(body, barrel, stock);
    rig.rightArm.add(gun);
  }

  private spawnPeacefulNpcs(): void {
    const specs: Array<{
      id: string;
      name: string;
      roleLabel: string;
      dialogue: string;
      region: GeologicalRegionId;
      outfitColor: string;
      accentColor: string;
      hairStyle: 'short_classic' | 'ponytail' | 'wavy' | 'helmet_visor';
      helmet?: boolean;
      waypoints: Array<{ x: number; z: number }>;
    }> = [
      {
        id: 'npc_camp_lead',
        name: 'دکتر پارسا علوی',
        roleLabel: 'سرپرست علمی پایگاه IKIU',
        dialogue:
          'سلام! نمونه‌های برداشتی را در آزمایشگاه بررسی کنید؛ در مناطق دوردست چهار گروه رقیب پایگاه‌های مسلح ساخته‌اند. قبل از یورش، تجهیزات و مهمات خود را آماده کنید.',
        region: 'camp',
        outfitColor: '#2e6358',
        accentColor: '#e0a854',
        hairStyle: 'short_classic',
        waypoints: [
          { x: -3.5, z: 18 },
          { x: 4.5, z: 22 },
          { x: 1.5, z: 27 },
        ],
      },
      {
        id: 'npc_camp_tech',
        name: 'مهندس نیلوفر کریمی',
        roleLabel: 'متخصص ناوگان و بالگرد',
        dialogue:
          'بالگرد قزوین H-2 روی سکوی پرواز کنار پایگاه آماده تیک‌آف است! خودروی ۴×۴، قایق اسکله و هواپیمای فرودگاه شرق هم کاملاً عملیاتی هستند.',
        region: 'camp',
        outfitColor: '#3c5a6d',
        accentColor: '#6bd0b0',
        hairStyle: 'ponytail',
        waypoints: [
          { x: 11, z: 26 },
          { x: 15, z: 32 },
          { x: -16, z: 34 },
        ],
      },
      {
        id: 'npc_airport_chief',
        name: 'کاپیتان آرمان فرهمند',
        roleLabel: 'مسئول برج مراقبت فرودگاه قزوین',
        dialogue:
          'هواپیمای اکتشافی IKIU-Sky روی رمپ اصلی باند پارک شده؛ با کلید E سوار شوید، موتور را روشن کنید [V] و روی باند ۳۶ شتاب بگیرید تا به پرواز درآیید.',
        region: 'airfield',
        outfitColor: '#2c3d4f',
        accentColor: '#f0b840',
        hairStyle: 'helmet_visor',
        helmet: true,
        waypoints: [
          { x: AIRPORT_POS.x + 22, z: AIRPORT_POS.z - 28 },
          { x: AIRPORT_POS.x + 22, z: AIRPORT_POS.z + 18 },
        ],
      },
      {
        id: 'npc_dock_sailor',
        name: 'کاپیتان بهرام شریفی',
        roleLabel: 'هدایتگر اسکله رودخانه',
        dialogue:
          'مسیر آبی از اینجا مستقیم به دریاچه بزرگ کوهستانی در جنوب‌شرق می‌رسد. در ساحل دریاچه اوپال آتشین گزارش شده است.',
        region: 'river',
        outfitColor: '#264459',
        accentColor: '#d99e32',
        hairStyle: 'short_classic',
        waypoints: [
          { x: 24, z: 15 },
          { x: 27, z: 21 },
        ],
      },
      {
        id: 'npc_village_merchant',
        name: 'حاج رحیم اکبری',
        roleLabel: 'بازرگان محلی روستای سنگ‌دره',
        dialogue:
          'خوش آمدید به سنگ‌دره! کوهنوردان می‌گویند کارتل نقاب طلایی در ارتفاعات غرب دژ مسلح برپا کرده و گنجینه طلا را حفاظت می‌کند.',
        region: 'settlement',
        outfitColor: '#5f4b3b',
        accentColor: '#c89143',
        hairStyle: 'wavy',
        waypoints: [
          { x: -192, z: 78 },
          { x: -199, z: 88 },
          { x: -187, z: 86 },
        ],
      },
      {
        id: 'npc_village_resident',
        name: 'مینا رضایی',
        roleLabel: 'راهنمای محلی کوهستان',
        dialogue:
          'در فلات طبقه‌طبقه‌ای جنوب‌غرب، نگهبانان کبالت اردوگاه جدیدی زده‌اند؛ مراقب دیده‌بان‌های مسلح و طوفان‌های عصرگاهی باشید.',
        region: 'settlement',
        outfitColor: '#594263',
        accentColor: '#e0a854',
        hairStyle: 'ponytail',
        waypoints: [
          { x: -201, z: 80 },
          { x: -195, z: 92 },
        ],
      },
      {
        id: 'npc_mine_foreman',
        name: 'مهندس رضا طاهری',
        roleLabel: 'سرکارگر معدن فعال قزوین',
        dialogue:
          'اینجا کانسار مس پورفیری و مولیبدنیت استخراج می‌کنیم. برای حفر چاه جدید از نقشه و ابزار ژئوفیزیک استفاده کنید.',
        region: 'active_mine',
        outfitColor: '#494e56',
        accentColor: '#e28432',
        hairStyle: 'short_classic',
        helmet: true,
        waypoints: [
          { x: -372, z: -252 },
          { x: -385, z: -265 },
          { x: -368, z: -266 },
        ],
      },
      {
        id: 'npc_lake_scientist',
        name: 'دکتر امین فرهادی',
        roleLabel: 'اقلیم‌شناس پایگاه دریاچه',
        dialogue:
          'بالا آمدن آب در طوفان‌های شدید به معنای سیلاب لحظه‌ای است. رسوب‌های کرانه دریاچه سرنخ خوبی از رگه‌های بالادست دارند.',
        region: 'lake',
        outfitColor: '#2e6358',
        accentColor: '#6bd0b0',
        hairStyle: 'short_classic',
        waypoints: [
          { x: 129, z: 179 },
          { x: 136, z: 186 },
        ],
      },
    ];

    for (const s of specs) {
      const p0 = s.waypoints[0];
      const rig = createHumanRig({
        outfitColorHex: s.outfitColor,
        accentColorHex: s.accentColor,
        hairStyle: s.hairStyle,
        outfitStyle: s.helmet ? 'specialized' : 'exploration',
        showHelmet: Boolean(s.helmet),
        showBackpack: !s.helmet,
      });
      rig.root.position.set(p0.x, terrainHeightAt(p0.x, p0.z), p0.z);

      // Compact HP bar for peaceful NPCs too (everything is damageable!)
      const hpBarBg = new THREE.Mesh(
        new THREE.PlaneGeometry(0.76, 0.09),
        new THREE.MeshBasicMaterial({ color: 0x111418, side: THREE.DoubleSide })
      );
      hpBarBg.position.y = 2.22;
      hpBarBg.visible = false;
      const hpBarFill = new THREE.Mesh(
        new THREE.PlaneGeometry(0.72, 0.06),
        new THREE.MeshBasicMaterial({ color: 0x6bd0b0, side: THREE.DoubleSide })
      );
      hpBarFill.position.z = 0.005;
      hpBarBg.add(hpBarFill);
      rig.root.add(hpBarBg);

      this.scene.add(rig.root);

      this.npcs.push({
        id: s.id,
        name: s.name,
        roleLabel: s.roleLabel,
        dialogue: s.dialogue,
        hostile: false,
        region: s.region,
        rig,
        waypoints: s.waypoints,
        wpIdx: 1 % s.waypoints.length,
        x: p0.x,
        z: p0.z,
        yaw: 0,
        speed: 1.45,
        alertState: 'patrol',
        alertTimer: 0,
        stunTimer: 0,
        respawnTimer: 0,
        attackCooldown: 0,
        homeX: p0.x,
        homeZ: p0.z,
        lastKnownX: p0.x,
        lastKnownZ: p0.z,
        hp: 100,
        maxHp: 100,
        hitFlashTimer: 0,
        fleeTimer: 0,
        hpBarBg,
        hpBarFill,
      });
    }
  }

  private buildFactionTent(primaryHex: string, secondaryHex: string): THREE.Group {
    const g = new THREE.Group();
    const clothMat = new THREE.MeshStandardMaterial({
      color: primaryHex,
      map: this.textures.canvasTent,
      normalMap: this.textures.tentNormal,
      roughness: 0.84,
      side: THREE.DoubleSide,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: secondaryHex, roughness: 0.55, metalness: 0.25 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x2a2f35, roughness: 0.5, metalness: 0.7 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.35, 3.8), clothMat);
    body.position.y = 1.18;
    body.castShadow = true;
    body.receiveShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.5, 1.5, 4), trimMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 3.05;
    roof.castShadow = true;
    const doorway = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 1.9, 0.25),
      new THREE.MeshStandardMaterial({ color: 0x111418, roughness: 0.9 })
    );
    doorway.position.set(0, 0.96, 1.88);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 4.1, 6), frameMat);
    pole.position.y = 2.05;
    g.add(body, roof, doorway, pole);
    return g;
  }

  private buildClimbableWatchtower(
    id: string,
    worldX: number,
    worldZ: number,
    accentColor: string,
    emblemColor: string,
    steelMat: THREE.MeshStandardMaterial,
    ladderMat: THREE.MeshStandardMaterial,
    legGeo: THREE.CylinderGeometry,
    deckGeo: THREE.BoxGeometry,
    railBarGeo: THREE.BoxGeometry,
    railPostGeo: THREE.CylinderGeometry,
    ladderRailGeo: THREE.CylinderGeometry,
    ladderRungGeo: THREE.CylinderGeometry,
    spotGeo: THREE.SphereGeometry,
    parent: THREE.Group,
    parentBaseY: number,
    rotY = 0
  ): THREE.Group {
    const tGroundY = terrainHeightAt(worldX, worldZ);
    const tower = new THREE.Group();
    tower.position.set(worldX - parent.position.x, tGroundY - parentBaseY, worldZ - parent.position.z);
    tower.rotation.y = rotY;

    // 4 sturdy outer steel legs (open center underneath so climber walks right up!)
    for (const [lx, lz] of [
      [-1.05, -1.05],
      [1.05, -1.05],
      [-1.05, 1.05],
      [1.05, 1.05],
    ]) {
      const leg = new THREE.Mesh(legGeo, steelMat);
      leg.position.set(lx, 2.35, lz);
      tower.add(leg);
    }

    // Elevated steel standing deck (2.6m x 2.6m, top surface at baseY + 4.72)
    const deck = new THREE.Mesh(deckGeo, steelMat);
    deck.position.y = 4.62;
    tower.add(deck);

    // Waist-high rails on 3 sides (-Z back, -X left, +X right), leaving +Z open for ladder entry!
    const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.55, metalness: 0.4 });
    const railBack = new THREE.Mesh(railBarGeo, accentMat);
    railBack.position.set(0, 5.55, -1.22);
    const railLeft = new THREE.Mesh(railBarGeo, accentMat);
    railLeft.rotation.y = Math.PI / 2;
    railLeft.position.set(-1.22, 5.55, 0);
    const railRight = new THREE.Mesh(railBarGeo, accentMat);
    railRight.rotation.y = Math.PI / 2;
    railRight.position.set(1.22, 5.55, 0);
    tower.add(railBack, railLeft, railRight);

    for (const [px, pz] of [
      [-1.22, -1.22],
      [1.22, -1.22],
      [-1.22, 1.22],
      [1.22, 1.22],
    ]) {
      const post = new THREE.Mesh(railPostGeo, steelMat);
      post.position.set(px, 5.18, pz);
      tower.add(post);
    }

    // Corner beacon spotlight (positioned at back corner so player sightline stays clear!)
    const spot = new THREE.Mesh(
      spotGeo,
      new THREE.MeshBasicMaterial({ color: emblemColor })
    );
    spot.position.set(1.15, 6.05, -1.15);
    tower.add(spot);

    // Bright industrial-yellow climbable ladder on the open +Z side
    const ladderOffsetZ = 1.38;
    const leftRail = new THREE.Mesh(ladderRailGeo, ladderMat);
    leftRail.position.set(-0.32, 2.75, ladderOffsetZ);
    const rightRail = new THREE.Mesh(ladderRailGeo, ladderMat);
    rightRail.position.set(0.32, 2.75, ladderOffsetZ);
    tower.add(leftRail, rightRail);

    for (let r = 0; r < 12; r++) {
      const rung = new THREE.Mesh(ladderRungGeo, ladderMat);
      rung.rotation.z = Math.PI / 2;
      rung.position.set(0, 0.36 + r * 0.4, ladderOffsetZ);
      tower.add(rung);
    }

    parent.add(tower);

    // Register climbable world-space ladder & elevated deck
    const sinR = Math.sin(rotY);
    const cosR = Math.cos(rotY);
    this.ladders.push({
      id,
      x: worldX + sinR * ladderOffsetZ,
      z: worldZ + cosR * ladderOffsetZ,
      baseY: tGroundY,
      topY: tGroundY + 4.74,
      deckX: worldX,
      deckZ: worldZ,
      deckHalfSize: 1.35,
      normalX: sinR,
      normalZ: cosR,
    });
    return tower;
  }

  private spawnFactionCamps(): void {
    // Shared geometries & materials across ALL 12 camps + base lookout tower (fast GPU!)
    const sandbagMat = new THREE.MeshStandardMaterial({ color: 0x8d7b5e, roughness: 0.92 });
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x35404b, roughness: 0.48, metalness: 0.5 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x242a30, roughness: 0.5, metalness: 0.72 });
    const ladderMat = new THREE.MeshStandardMaterial({ color: 0xd9a13b, roughness: 0.42, metalness: 0.45 });
    const padGeo = new THREE.CylinderGeometry(16.5, 17.5, 0.16, 16);
    const padMat = new THREE.MeshStandardMaterial({ color: 0x45423c, roughness: 0.95 });
    const wallGeo = new THREE.BoxGeometry(3.8, 1.15, 0.9);
    const legGeo = new THREE.CylinderGeometry(0.08, 0.11, 4.7, 6);
    const deckGeo = new THREE.BoxGeometry(2.6, 0.2, 2.6);
    const railBarGeo = new THREE.BoxGeometry(2.5, 0.09, 0.09);
    const railPostGeo = new THREE.CylinderGeometry(0.045, 0.045, 1.0, 5);
    const ladderRailGeo = new THREE.CylinderGeometry(0.036, 0.036, 5.5, 5);
    const ladderRungGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.64, 5);
    const spotGeo = new THREE.SphereGeometry(0.22, 6, 6);
    const statusGeo = new THREE.SphereGeometry(0.11, 6, 6);
    const hpBgGeo = new THREE.PlaneGeometry(0.76, 0.09);
    const hpBgMat = new THREE.MeshBasicMaterial({ color: 0x111418, side: THREE.DoubleSide });
    const hpFillGeo = new THREE.PlaneGeometry(0.72, 0.06);
    const hpFillMat = new THREE.MeshBasicMaterial({ color: 0xe34234, side: THREE.DoubleSide });
    const ammoMat = new THREE.MeshStandardMaterial({ color: 0x2d4a35, roughness: 0.65, metalness: 0.35 });
    const ammoTrim = new THREE.MeshStandardMaterial({
      color: 0xf0c24b,
      emissive: 0x5c420c,
      emissiveIntensity: 0.5,
    });
    const ammoBoxGeo = new THREE.BoxGeometry(1.15, 0.65, 0.72);
    const ammoBandGeo = new THREE.BoxGeometry(1.2, 0.12, 0.76);
    const ammoIconGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
    const depotBoxGeo = new THREE.BoxGeometry(1.55, 1.0, 1.1);
    const depotLidGeo = new THREE.BoxGeometry(1.62, 0.16, 1.16);
    const depotBeaconGeo = new THREE.OctahedronGeometry(0.2, 0);

    // Friendly Base Camp Lookout Watchtower with bright climbable ladder right near spawn!
    const baseTowerGroup = new THREE.Group();
    const baseTowerX = -15.5;
    const baseTowerZ = 31.5;
    const baseTowerY = terrainHeightAt(baseTowerX, baseTowerZ);
    baseTowerGroup.position.set(baseTowerX, baseTowerY, baseTowerZ);
    this.buildClimbableWatchtower(
      'ladder_base_camp',
      baseTowerX,
      baseTowerZ,
      '#4fa287',
      '#6bd0b0',
      steelMat,
      ladderMat,
      legGeo,
      deckGeo,
      railBarGeo,
      railPostGeo,
      ladderRailGeo,
      ladderRungGeo,
      spotGeo,
      baseTowerGroup,
      baseTowerY,
      0.55
    );
    this.scene.add(baseTowerGroup);

    FACTION_CAMPS.forEach((camp, idx) => {
      const pal = FACTION_PALETTE[camp.factionId];
      const baseY = terrainHeightAt(camp.x, camp.z);
      const campGroup = new THREE.Group();
      campGroup.position.set(camp.x, baseY, camp.z);
      this.campGroups.push({ group: campGroup, x: camp.x, z: camp.z });

      // Gravel camp pad
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.y = 0.04;
      pad.receiveShadow = true;
      campGroup.add(pad);

      // Faction Command Tent + Supply Shelter (destructible by RPG!)
      const cmdTent = this.buildFactionTent(pal.primary, pal.secondary);
      const cmdY = terrainHeightAt(camp.x - 7.5, camp.z - 5.5);
      cmdTent.position.set(-7.5, cmdY - baseY, -5.5);
      cmdTent.rotation.y = 0.55;
      campGroup.add(cmdTent);
      const cmdOb = { x: camp.x - 7.5, z: camp.z - 5.5, r: 2.8 };
      this.obstacles.push(cmdOb);
      this.destructibleProps.push({
        id: `cmd_${camp.id}`,
        campId: camp.id,
        mesh: cmdTent,
        x: camp.x - 7.5,
        y: cmdY + 1.4,
        z: camp.z - 5.5,
        r: 2.9,
        destroyed: false,
        obstacleRef: cmdOb,
      });

      const barracksTent = this.buildFactionTent(pal.secondary, pal.primary);
      barracksTent.scale.setScalar(0.82);
      const barY = terrainHeightAt(camp.x + 8.2, camp.z - 4.8);
      barracksTent.position.set(8.2, barY - baseY, -4.8);
      barracksTent.rotation.y = -0.65;
      campGroup.add(barracksTent);
      const barOb = { x: camp.x + 8.2, z: camp.z - 4.8, r: 2.4 };
      this.obstacles.push(barOb);
      this.destructibleProps.push({
        id: `bar_${camp.id}`,
        campId: camp.id,
        mesh: barracksTent,
        x: camp.x + 8.2,
        y: barY + 1.2,
        z: camp.z - 4.8,
        r: 2.5,
        destroyed: false,
        obstacleRef: barOb,
      });

      // Climbable Guard Watchtower with open deck & yellow ladder (NO center blocker, destructible by RPG!)
      const towerObj = this.buildClimbableWatchtower(
        `ladder_${camp.id}`,
        camp.x + 6.2,
        camp.z + 6.8,
        pal.primary,
        pal.emblem,
        steelMat,
        ladderMat,
        legGeo,
        deckGeo,
        railBarGeo,
        railPostGeo,
        ladderRailGeo,
        ladderRungGeo,
        spotGeo,
        campGroup,
        baseY,
        Math.PI
      );
      this.destructibleProps.push({
        id: `tower_${camp.id}`,
        campId: camp.id,
        mesh: towerObj,
        x: camp.x + 6.2,
        y: terrainHeightAt(camp.x + 6.2, camp.z + 6.8) + 2.6,
        z: camp.z + 6.8,
        r: 2.1,
        destroyed: false,
        ladderId: `ladder_${camp.id}`,
      });

      // Perimeter Defensive Sandbag Barricades (4 entry arcs leaving wide tactical gaps, destructible!)
      const wallAngles = [0.25, 1.85, 3.4, 5.0];
      wallAngles.forEach((wa, wIdx) => {
        const wx = Math.cos(wa) * 12.2;
        const wz = Math.sin(wa) * 12.2;
        const wy = terrainHeightAt(camp.x + wx, camp.z + wz) - baseY;
        const wall = new THREE.Mesh(wallGeo, sandbagMat);
        wall.position.set(wx, wy + 0.56, wz);
        wall.rotation.y = -wa + Math.PI / 2;
        campGroup.add(wall);
        const wallOb = { x: camp.x + wx, z: camp.z + wz, r: 1.55 };
        this.obstacles.push(wallOb);
        this.destructibleProps.push({
          id: `wall_${camp.id}_${wIdx}`,
          campId: camp.id,
          mesh: wall,
          x: camp.x + wx,
          y: baseY + wy + 0.6,
          z: camp.z + wz,
          r: 1.8,
          destroyed: false,
          obstacleRef: wallOb,
        });
      });

      // Animated Waving Faction Flagpole at Camp Center-North (swappable to our team flag once captured!)
      const flag = createFactionAnimatedFlag(camp.factionId, this.textures, idx * 1.4);
      const fx = camp.x + 0.5;
      const fz = camp.z - 8.2;
      flag.group.position.set(fx, terrainHeightAt(fx, fz), fz);
      let finialMesh: THREE.Mesh | null = null;
      for (const ch of flag.group.children) {
        if (ch instanceof THREE.Mesh && ch.geometry instanceof THREE.OctahedronGeometry) {
          finialMesh = ch;
          break;
        }
      }
      this.campFlagEntries.set(camp.id, {
        flag,
        finial: finialMesh,
        captured: false,
        targetTopY: flag.clothMesh.position.y,
        hoistStartElapsed: null,
      });
      this.scene.add(flag.group);
      this.factionFlags.push(flag);
      this.obstacles.push({ x: fx, z: fz, r: 0.7 });

      // Tactical Radar / Satellite Communications Mast beside Command Tent
      const radar = new THREE.Group();
      const rx = -10.8;
      const rz = -0.8;
      radar.position.set(rx, terrainHeightAt(camp.x + rx, camp.z + rz) - baseY, rz);
      const radarBase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.35, 1.15), steelMat);
      radarBase.position.y = 0.18;
      const radarPole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 3.8, 8), steelMat);
      radarPole.position.y = 2.05;
      radarPole.castShadow = true;
      const dish = new THREE.Mesh(
        new THREE.ConeGeometry(1.15, 0.55, 14, 1, true),
        new THREE.MeshStandardMaterial({ color: 0xd9dde0, roughness: 0.45, metalness: 0.35, side: THREE.DoubleSide })
      );
      dish.position.set(0.25, 3.75, 0.25);
      dish.rotation.set(Math.PI * 0.62, 0.4, 0.1);
      const feedHorn = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 8, 6),
        new THREE.MeshStandardMaterial({ color: pal.secondary, emissive: pal.primary, emissiveIntensity: 1.0 })
      );
      feedHorn.position.set(0.45, 3.92, 0.55);
      radar.add(radarBase, radarPole, dish, feedHorn);
      campGroup.add(radar);
      const radarOb = { x: camp.x + rx, z: camp.z + rz, r: 0.9 };
      this.obstacles.push(radarOb);
      this.destructibleProps.push({
        id: `radar_${camp.id}`,
        campId: camp.id,
        mesh: radar,
        x: camp.x + rx,
        y: terrainHeightAt(camp.x + rx, camp.z + rz) + 2.0,
        z: camp.z + rz,
        r: 1.4,
        destroyed: false,
        obstacleRef: radarOb,
      });

      // Portable Diesel Generator + Floodlight Tripod
      const genGroup = new THREE.Group();
      const gx = 9.2;
      const gz = 1.6;
      genGroup.position.set(gx, terrainHeightAt(camp.x + gx, camp.z + gz) - baseY, gz);
      const genBody = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 1.05, 0.95),
        new THREE.MeshStandardMaterial({ color: pal.primary, roughness: 0.48, metalness: 0.42 })
      );
      genBody.position.y = 0.55;
      genBody.castShadow = true;
      const genGrille = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.65, 1.0), steelMat);
      genGrille.position.y = 0.56;
      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.72, 6), steelMat);
      exhaust.position.set(0.58, 1.38, -0.2);
      const lightPole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 2.75, 6), steelMat);
      lightPole.position.set(-1.35, 1.38, 0.25);
      const lightBar = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 0.18), steelMat);
      lightBar.position.set(-1.35, 2.78, 0.25);
      const lampMat = new THREE.MeshStandardMaterial({
        color: 0xfff3c4,
        emissive: 0xffd27a,
        emissiveIntensity: 1.5,
      });
      const lampL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.08), lampMat);
      lampL.position.set(-1.55, 2.78, 0.36);
      const lampR = lampL.clone();
      lampR.position.x = -1.15;
      genGroup.add(genBody, genGrille, exhaust, lightPole, lightBar, lampL, lampR);
      campGroup.add(genGroup);
      const genOb = { x: camp.x + gx, z: camp.z + gz, r: 1.15 };
      this.obstacles.push(genOb);
      this.destructibleProps.push({
        id: `gen_${camp.id}`,
        campId: camp.id,
        mesh: genGroup,
        x: camp.x + gx,
        y: terrainHeightAt(camp.x + gx, camp.z + gz) + 0.9,
        z: camp.z + gz,
        r: 1.35,
        destroyed: false,
        obstacleRef: genOb,
      });

      // Stacked Supply Pallets & Cargo Crates near Barracks
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5a37, roughness: 0.9 });
      const stack = new THREE.Group();
      const sx = 5.4;
      const sz = -7.2;
      stack.position.set(sx, terrainHeightAt(camp.x + sx, camp.z + sz) - baseY, sz);
      const pallet = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 1.8), woodMat);
      pallet.position.y = 0.08;
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 0.85), woodMat);
      c1.position.set(-0.62, 0.58, -0.2);
      c1.rotation.y = 0.08;
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.78, 0.9), crateMat);
      c2.position.set(0.62, 0.55, 0.15);
      const c3 = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.65, 0.76), woodMat);
      c3.position.set(-0.15, 1.33, -0.1);
      c3.rotation.y = -0.18;
      // Medical supply box (white with red cross)
      const medBox = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.42, 0.46),
        new THREE.MeshStandardMaterial({ color: 0xf0f2f0, roughness: 0.45 })
      );
      medBox.position.set(0.62, 1.15, 0.15);
      const crossMat = new THREE.MeshBasicMaterial({ color: 0xd93838 });
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.02), crossMat);
      crossH.position.set(0.62, 1.16, 0.39);
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.02), crossMat);
      crossV.position.set(0.62, 1.16, 0.39);
      stack.add(pallet, c1, c2, c3, medBox, crossH, crossV);
      campGroup.add(stack);
      const stackOb = { x: camp.x + sx, z: camp.z + sz, r: 1.4 };
      this.obstacles.push(stackOb);
      this.destructibleProps.push({
        id: `stack_${camp.id}`,
        campId: camp.id,
        mesh: stack,
        x: camp.x + sx,
        y: terrainHeightAt(camp.x + sx, camp.z + sz) + 0.85,
        z: camp.z + sz,
        r: 1.55,
        destroyed: false,
        obstacleRef: stackOb,
      });

      // Field Command Radio Table & Crate Bench
      const tableGrp = new THREE.Group();
      const tx2 = -2.8;
      const tz2 = 5.4;
      tableGrp.position.set(tx2, terrainHeightAt(camp.x + tx2, camp.z + tz2) - baseY, tz2);
      const tableTop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 1.0), woodMat);
      tableTop.position.y = 0.85;
      for (const [lx, lz] of [
        [-0.9, -0.38],
        [0.9, -0.38],
        [-0.9, 0.38],
        [0.9, 0.38],
      ]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 0.08), steelMat);
        leg.position.set(lx, 0.42, lz);
        tableGrp.add(leg);
      }
      const radioBox = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.34, 0.32), steelMat);
      radioBox.position.set(-0.45, 1.07, -0.15);
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.95, 4), steelMat);
      antenna.position.set(-0.62, 1.68, -0.18);
      const mapSheet = new THREE.Mesh(
        new THREE.BoxGeometry(0.78, 0.02, 0.56),
        new THREE.MeshStandardMaterial({ color: 0xe6d8b8, roughness: 0.85 })
      );
      mapSheet.position.set(0.35, 0.92, 0.08);
      mapSheet.rotation.y = 0.22;
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.46, 0.42), woodMat);
      bench.position.set(0, 0.23, 0.92);
      tableGrp.add(tableTop, radioBox, antenna, mapSheet, bench);
      campGroup.add(tableGrp);
      const tblOb = { x: camp.x + tx2, z: camp.z + tz2, r: 1.25 };
      this.obstacles.push(tblOb);
      this.destructibleProps.push({
        id: `tbl_${camp.id}`,
        campId: camp.id,
        mesh: tableGrp,
        x: camp.x + tx2,
        y: terrainHeightAt(camp.x + tx2, camp.z + tz2) + 0.7,
        z: camp.z + tz2,
        r: 1.4,
        destroyed: false,
        obstacleRef: tblOb,
      });

      // Campfire Stone Ring with Warm Glowing Embers & Seating Logs
      const fireGrp = new THREE.Group();
      const cfx = 1.6;
      const cfz = 6.2;
      fireGrp.position.set(cfx, terrainHeightAt(camp.x + cfx, camp.z + cfz) - baseY, cfz);
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x56595c, roughness: 0.92 });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), stoneMat);
        st.position.set(Math.cos(a) * 0.65, 0.12, Math.sin(a) * 0.65);
        fireGrp.add(st);
      }
      const ember = new THREE.Mesh(
        new THREE.ConeGeometry(0.36, 0.45, 7),
        new THREE.MeshStandardMaterial({ color: 0xff8a2b, emissive: 0xff4c00, emissiveIntensity: 1.6 })
      );
      ember.position.y = 0.22;
      const logMat = new THREE.MeshStandardMaterial({ color: 0x4b3624, roughness: 0.96 });
      const logA = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 1.4, 7), logMat);
      logA.rotation.z = Math.PI / 2;
      logA.position.set(0, 0.16, 1.45);
      const logB = logA.clone();
      logB.position.set(1.45, 0.16, 0);
      logB.rotation.set(0, Math.PI / 2, Math.PI / 2);
      fireGrp.add(ember, logA, logB);
      campGroup.add(fireGrp);

      this.scene.add(campGroup);

      // 1. Primary High-Value Loot Crate (guarded_crate)
      const trimMat = new THREE.MeshStandardMaterial({
        color: pal.secondary,
        emissive: pal.primary,
        emissiveIntensity: 0.55,
        roughness: 0.3,
        metalness: 0.7,
      });
      const depotMesh = new THREE.Group();
      depotMesh.position.set(camp.x, baseY, camp.z);
      const box = new THREE.Mesh(depotBoxGeo, crateMat);
      box.position.y = 0.5;
      const lid = new THREE.Mesh(depotLidGeo, trimMat);
      lid.position.y = 1.04;
      const beacon = new THREE.Mesh(depotBeaconGeo, trimMat);
      beacon.position.y = 1.55;
      depotMesh.add(box, lid, beacon);
      this.scene.add(depotMesh);

      const legacyId = LEGACY_DEPOT_IDS[camp.id] ?? `depot_${camp.id}`;
      this.depots.push({
        id: legacyId,
        campId: camp.id,
        factionId: camp.factionId,
        kind: 'guarded_crate',
        title: camp.depotTitle,
        region: camp.region,
        x: camp.x,
        z: camp.z,
        rewardCredits: camp.rewardCredits,
        rewardGems: camp.rewardGems,
        rewardAmmo: 36,
        crateMesh: depotMesh,
        collected: false,
      });

      // 2. Tactical Ammo & Med Supply Crate beside the Command Tent
      const ax = camp.x - 5.2;
      const az = camp.z - 2.4;
      const ay = terrainHeightAt(ax, az);
      const ammoMesh = new THREE.Group();
      ammoMesh.position.set(ax, ay, az);
      const aBox = new THREE.Mesh(ammoBoxGeo, ammoMat);
      aBox.position.y = 0.32;
      const aBand = new THREE.Mesh(ammoBandGeo, ammoTrim);
      aBand.position.y = 0.56;
      const aIcon = new THREE.Mesh(ammoIconGeo, ammoTrim);
      aIcon.position.y = 1.05;
      ammoMesh.add(aBox, aBand, aIcon);
      this.scene.add(ammoMesh);

      this.depots.push({
        id: `ammo_${camp.id}`,
        campId: camp.id,
        factionId: camp.factionId,
        kind: 'ammo_crate',
        title: `جعبه مهمات و کمک‌های اولیه (${pal.name})`,
        region: camp.region,
        x: ax,
        z: az,
        rewardCredits: 320,
        rewardGems: 0,
        rewardAmmo: 48,
        crateMesh: ammoMesh,
        collected: false,
      });

      // 3. Heavily Garrisoned Faction Soldiers (8–9 armed soldiers per camp in staggered rings)
      for (let g = 0; g < camp.guardCount; g++) {
        const ring = g % 3;
        const offsetA = (g / camp.guardCount) * Math.PI * 2 + ring * 0.22;
        const patrolR = ring === 0 ? 6.8 : ring === 1 ? 11.2 : 15.0;
        const wps = [
          { x: camp.x + Math.cos(offsetA) * patrolR, z: camp.z + Math.sin(offsetA) * patrolR },
          {
            x: camp.x + Math.cos(offsetA + 1.35) * (patrolR + 1.2),
            z: camp.z + Math.sin(offsetA + 1.35) * (patrolR + 1.2),
          },
          { x: camp.x + Math.cos(offsetA + 2.8) * patrolR, z: camp.z + Math.sin(offsetA + 2.8) * patrolR },
        ];
        const rig = createHumanRig({
          outfitColorHex: pal.outfitHex,
          accentColorHex: pal.accentHex,
          hairStyle: 'helmet_visor',
          outfitStyle: 'specialized',
          showHelmet: true,
          showBackpack: false,
          securityBadge: true,
        });
        this.attachGuardWeaponMesh(rig, pal.accentHex);
        rig.root.position.set(wps[0].x, terrainHeightAt(wps[0].x, wps[0].z), wps[0].z);

        const statusMat = new THREE.MeshBasicMaterial({ color: 0x4fa287 });
        const statusMesh = new THREE.Mesh(statusGeo, statusMat);
        statusMesh.position.y = 2.08;
        rig.root.add(statusMesh);

        // Compact floating HP bar (shown cleanly once guard takes damage)
        const hpBarBg = new THREE.Mesh(hpBgGeo, hpBgMat);
        hpBarBg.position.y = 2.28;
        hpBarBg.visible = false;
        const hpBarFill = new THREE.Mesh(hpFillGeo, hpFillMat);
        hpBarFill.position.z = 0.005;
        hpBarBg.add(hpBarFill);
        rig.root.add(hpBarBg);

        this.scene.add(rig.root);

        this.npcs.push({
          id: `guard_${camp.id}_${g}`,
          name: `محافظ ${pal.name} #${g + 1}`,
          roleLabel: `نیروی مسلح ${pal.name}`,
          dialogue: 'منطقه عملیاتی جناح رقیب — هر متجاوزی متوقف می‌شود!',
          hostile: true,
          factionId: camp.factionId,
          campId: camp.id,
          region: camp.region,
          rig,
          waypoints: wps,
          wpIdx: 1,
          x: wps[0].x,
          z: wps[0].z,
          yaw: 0,
          speed: 2.15,
          alertState: 'patrol',
          alertTimer: 0,
          stunTimer: 0,
          respawnTimer: 0,
          attackCooldown: 0.6 + g * 0.25,
          homeX: camp.x,
          homeZ: camp.z,
          lastKnownX: camp.x,
          lastKnownZ: camp.z,
          hp: 100,
          maxHp: 100,
          hitFlashTimer: 0,
          statusMesh,
          hpBarBg,
          hpBarFill,
        });
      }

      // 4. Two Explosive Red Fuel Barrels per rival camp
      for (const [bIdx, [bxOff, bzOff]] of [
        [-2.8, 3.6],
        [4.2, -1.6],
      ].entries()) {
        const bx = camp.x + bxOff;
        const bz = camp.z + bzOff;
        const mesh = createExplosiveBarrelMesh();
        mesh.position.set(bx, terrainHeightAt(bx, bz), bz);
        this.scene.add(mesh);
        this.barrels.push({
          id: `barrel_${camp.id}_${bIdx}`,
          campId: camp.id,
          x: bx,
          z: bz,
          mesh,
          intact: true,
          respawnTimer: 0,
        });
      }

      // 5. Camp Guardian Dinosaur (matching DINOSAUR_SPECIES by campId)
      const dinoSpec = DINOSAUR_SPECIES.find((sp) => sp.campId === camp.id);
      if (dinoSpec) {
        const dx = camp.x + 15.5;
        const dz = camp.z + 10.5;
        const rig = createDinosaurMesh(dinoSpec);
        rig.root.position.set(dx, terrainHeightAt(dx, dz), dz);
        this.scene.add(rig.root);
        this.dinosaurs.push({
          id: `dino_${camp.id}`,
          spec: dinoSpec,
          campId: camp.id,
          factionId: camp.factionId,
          rig,
          x: dx,
          z: dz,
          homeX: camp.x + 14,
          homeZ: camp.z + 12,
          yaw: 0,
          hp: dinoSpec.hp,
          maxHp: dinoSpec.hp,
          alive: true,
          respawnTimer: 0,
          attackCooldown: 1.4,
          hitFlashTimer: 0,
          patrolAngle: idx * 1.3,
        });
      }
    });
  }

  private spawnFossilFromDinosaur(dino: WorldDinosaurEntity): void {
    const fId = `fossil_${dino.spec.id}_${Date.now()}`;
    const mesh = createDinosaurFossilMesh(dino.spec);
    mesh.position.set(dino.x, terrainHeightAt(dino.x, dino.z), dino.z);
    mesh.rotation.y = dino.yaw;
    this.scene.add(mesh);
    this.fossils.push({
      id: fId,
      spec: dino.spec,
      x: dino.x,
      z: dino.z,
      mesh,
      collected: false,
    });
  }

  markFossilCollected(fossilId: string): WorldFossilPickup | null {
    const f = this.fossils.find((x) => x.id === fossilId);
    if (!f || f.collected) return null;
    f.collected = true;
    f.mesh.visible = false;
    return f;
  }

  syncClearedDepots(clearedIds: string[]): void {
    const set = new Set(clearedIds);
    for (const d of this.depots) {
      d.collected = set.has(d.id);
      d.crateMesh.visible = !d.collected;
    }
  }

  markDepotCleared(depotId: string): GuardedDepotDef | null {
    const d = this.depots.find((x) => x.id === depotId);
    if (!d || d.collected) return null;
    d.collected = true;
    d.crateMesh.visible = false;
    return d;
  }

  /** A camp is considered conquered if its main depot is looted OR all hostile guards there are defeated */
  isCampCleared(campId: string): boolean {
    if (this.capturedCampIds.has(campId)) return true;
    const mainDepot = this.depots.find((d) => d.campId === campId && d.kind === 'guarded_crate');
    if (mainDepot?.collected) return true;
    const livingGuards = this.npcs.filter(
      (n) => n.hostile && n.campId === campId && n.alertState !== 'dead'
    );
    return livingGuards.length === 0;
  }

  private applyOwnFlagVisual(campId: string, animateHoist: boolean): boolean {
    const entry = this.campFlagEntries.get(campId);
    if (!entry) return false;
    const mat = entry.flag.clothMesh.material as THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial;
    mat.map = this.textures.flagTexture;
    mat.needsUpdate = true;
    if (entry.finial) {
      const fMat = entry.finial.material as THREE.MeshStandardMaterial;
      fMat.color.setHex(0xe0a854);
      fMat.emissive.setHex(0x4fa287);
      fMat.emissiveIntensity = 0.55;
      fMat.needsUpdate = true;
    }
    entry.captured = true;
    if (animateHoist) {
      entry.hoistStartElapsed = -1; // Latched to current elapsed on next animateFlags tick
      entry.flag.clothMesh.position.y = 2.05;
    } else {
      entry.hoistStartElapsed = null;
      entry.flag.clothMesh.position.y = entry.targetTopY;
    }
    this.capturedCampIds.add(campId);
    return true;
  }

  captureCampFlag(campId: string): boolean {
    if (!this.isCampCleared(campId)) return false;
    return this.applyOwnFlagVisual(campId, true);
  }

  syncCapturedCamps(campIds: string[]): void {
    this.capturedCampIds = new Set(campIds);
    for (const cid of campIds) {
      this.applyOwnFlagVisual(cid, false);
    }
  }

  /** Ray-test against live enemy camp structures so RPG rockets detonate directly on tents/walls/towers */
  findDestructibleRayHit(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): THREE.Vector3 | null {
    let bestProj = maxDist;
    let hitPoint: THREE.Vector3 | null = null;
    for (let i = 0; i < this.destructibleProps.length; i++) {
      const p = this.destructibleProps[i];
      if (p.destroyed) continue;
      const vx = p.x - origin.x;
      const vy = p.y - origin.y;
      const vz = p.z - origin.z;
      const proj = vx * dir.x + vy * dir.y + vz * dir.z;
      if (proj < 0 || proj > bestProj + p.r) continue;
      const px = vx - dir.x * proj;
      const py = vy - dir.y * proj;
      const pz = vz - dir.z * proj;
      const hr = p.r + 0.55;
      if (px * px + py * py + pz * pz <= hr * hr) {
        bestProj = proj;
        hitPoint = origin.clone().addScaledVector(dir, Math.max(0, proj - p.r * 0.35));
      }
    }
    return hitPoint;
  }

  /** Destroys enemy camp structures (tents, towers, barricades, radar, generators, crates) inside an explosion */
  destroyPropsInBlast(
    pos: THREE.Vector3,
    radiusM: number
  ): { count: number; debris: Array<{ x: number; y: number; z: number }> } {
    const rSq = radiusM * radiusM;
    const debris: Array<{ x: number; y: number; z: number }> = [];
    let count = 0;
    for (let i = 0; i < this.destructibleProps.length; i++) {
      const p = this.destructibleProps[i];
      if (p.destroyed) continue;
      const dx = p.x - pos.x;
      const dy = p.y - pos.y;
      const dz = p.z - pos.z;
      if (dx * dx + dy * dy + dz * dz <= rSq + p.r * p.r) {
        p.destroyed = true;
        p.mesh.visible = false;
        if (p.obstacleRef) {
          p.obstacleRef.r = 0;
        }
        if (p.ladderId) {
          const lIdx = this.ladders.findIndex((l) => l.id === p.ladderId);
          if (lIdx !== -1) this.ladders.splice(lIdx, 1);
        }
        count++;
        debris.push({ x: p.x, y: p.y, z: p.z });
      }
    }
    return { count, debris };
  }

  /** Propagates alert to living guards inside the SAME faction camp */
  private propagateCampAlert(campId: string, kx: number, kz: number, state: 'alert' | 'search', radiusM = 28): void {
    for (const npc of this.npcs) {
      if (!npc.hostile || npc.campId !== campId) continue;
      if (npc.alertState === 'dead' || npc.alertState === 'stunned') continue;
      if (Math.hypot(npc.x - kx, npc.z - kz) <= radiusM || Math.hypot(npc.homeX - kx, npc.homeZ - kz) <= 45) {
        if (npc.alertState !== 'alert') {
          npc.alertState = state;
        }
        npc.alertTimer = Math.max(npc.alertTimer, state === 'alert' ? 7.5 : 6.0);
        npc.lastKnownX = kx;
        npc.lastKnownZ = kz;
        if (npc.statusMesh) {
          (npc.statusMesh.material as THREE.MeshBasicMaterial).color.setHex(
            npc.alertState === 'alert' ? 0xd9534f : 0xe0a854
          );
        }
      }
    }
  }

  /** Noise propagation when the player fires a firearm: ONLY nearby camps react */
  alertFromGunshot(originX: number, originZ: number, noiseRadius = 58): void {
    const alertedCamps = new Set<string>();
    for (const npc of this.npcs) {
      if (!npc.hostile || npc.alertState === 'dead' || npc.alertState === 'stunned') continue;
      const dist = Math.hypot(npc.x - originX, npc.z - originZ);
      if (dist <= noiseRadius) {
        const nextState = dist <= 30 ? 'alert' : 'search';
        npc.alertState = nextState;
        npc.alertTimer = nextState === 'alert' ? 7.5 : 6.5;
        npc.lastKnownX = originX;
        npc.lastKnownZ = originZ;
        if (npc.statusMesh) {
          (npc.statusMesh.material as THREE.MeshBasicMaterial).color.setHex(
            nextState === 'alert' ? 0xd9534f : 0xe0a854
          );
        }
        if (npc.campId) alertedCamps.add(npc.campId);
      }
    }
    alertedCamps.forEach((cid) => this.propagateCampAlert(cid, originX, originZ, 'search', 30));
  }

  /** Ray-vs-capsule damage test covering explosive barrels, armored dinosaurs, guards & peaceful NPCs */
  damageHostileRay(
    rayOrigin: THREE.Vector3,
    rayDir: THREE.Vector3,
    maxRange: number,
    damage: number
  ): RayDamageResult {
    let bestT = maxRange;
    let hitNpc: WorldNpcEntity | null = null;
    let hitDino: WorldDinosaurEntity | null = null;
    let hitBarrel: ExplosiveBarrelEntity | null = null;
    let headshot = false;
    const hitPoint = new THREE.Vector3();

    // 1. Check explosive barrels
    for (const b of this.barrels) {
      if (!b.intact) continue;
      const by = terrainHeightAt(b.x, b.z) + 0.56;
      const ox = rayOrigin.x - b.x;
      const oy = rayOrigin.y - by;
      const oz = rayOrigin.z - b.z;
      const proj = -(ox * rayDir.x + oy * rayDir.y + oz * rayDir.z);
      if (proj < 0 || proj > bestT) continue;
      const px = rayOrigin.x + rayDir.x * proj;
      const py = rayOrigin.y + rayDir.y * proj;
      const pz = rayOrigin.z + rayDir.z * proj;
      if (Math.hypot(px - b.x, pz - b.z) <= 0.52 && Math.abs(py - by) <= 0.72) {
        bestT = proj;
        hitBarrel = b;
        hitNpc = null;
        hitDino = null;
        headshot = false;
        hitPoint.set(px, py, pz);
      }
    }

    // 2. Check armored camp dinosaurs
    for (const d of this.dinosaurs) {
      if (!d.alive) continue;
      const baseY = d.rig.root.position.y;
      const s = d.spec.scale;
      const cy = baseY + (d.spec.bodyStyle === 'theropod' ? 2.15 : 1.55) * s;
      const ox = rayOrigin.x - d.x;
      const oy = rayOrigin.y - cy;
      const oz = rayOrigin.z - d.z;
      const proj = -(ox * rayDir.x + oy * rayDir.y + oz * rayDir.z);
      if (proj < 0 || proj > bestT) continue;
      const px = rayOrigin.x + rayDir.x * proj;
      const py = rayOrigin.y + rayDir.y * proj;
      const pz = rayOrigin.z + rayDir.z * proj;
      const horizR = 1.9 * s;
      if (Math.hypot(px - d.x, pz - d.z) <= horizR && py >= baseY && py <= baseY + 4.4 * s) {
        bestT = proj;
        hitDino = d;
        hitNpc = null;
        hitBarrel = null;
        headshot = false;
        hitPoint.set(px, py, pz);
      }
    }

    // 3. Check ALL living NPCs (both hostile guards AND peaceful doctors/engineers/pilots/villagers!)
    for (const npc of this.npcs) {
      if (npc.alertState === 'dead') continue;
      const baseY = npc.rig.root.position.y;
      const cx = npc.x;
      const cy = baseY + 1.0;
      const cz = npc.z;
      const ox = rayOrigin.x - cx;
      const oy = rayOrigin.y - cy;
      const oz = rayOrigin.z - cz;
      const proj = -(ox * rayDir.x + oy * rayDir.y + oz * rayDir.z);
      if (proj < 0 || proj > bestT) continue;

      const px = rayOrigin.x + rayDir.x * proj;
      const py = rayOrigin.y + rayDir.y * proj;
      const pz = rayOrigin.z + rayDir.z * proj;
      const horizD = Math.hypot(px - cx, pz - cz);
      if (horizD <= 0.64 && py >= baseY + 0.02 && py <= baseY + 1.98) {
        bestT = proj;
        hitNpc = npc;
        hitDino = null;
        hitBarrel = null;
        headshot = py - baseY >= 1.44;
        hitPoint.set(px, py, pz);
      }
    }

    if (hitBarrel) {
      hitBarrel.intact = false;
      hitBarrel.mesh.visible = false;
      hitBarrel.respawnTimer = 110;
      return {
        hit: true,
        killed: true,
        headshot: false,
        barrelDetonatedAt: hitPoint.clone(),
        hitPoint,
      };
    }

    if (hitDino) {
      // Ordinary bullets deflect heavily off dinosaur armor (~8% chip damage) — players must use RPG-7!
      const chipDmg = Math.max(2, Math.round(damage * 0.08));
      hitDino.hp = Math.max(1, hitDino.hp - chipDmg);
      hitDino.hitFlashTimer = 0.14;
      const pct = Math.max(0.02, hitDino.hp / hitDino.maxHp);
      hitDino.rig.hpBarFill.scale.x = pct;
      hitDino.rig.hpBarFill.position.x = -(1 - pct) * 0.91;
      return {
        hit: true,
        killed: false,
        headshot: false,
        npcId: hitDino.id,
        npcName: hitDino.spec.name,
        factionId: hitDino.factionId,
        isDinosaur: true,
        dinosaurEra: hitDino.spec.eraShort,
        armoredDeflect: true,
        hitPoint,
      };
    }

    if (!hitNpc) {
      return { hit: false, killed: false, headshot: false };
    }

    const finalDmg = Math.round(damage * (headshot ? 1.65 : 1.0));
    hitNpc.hp = Math.max(0, hitNpc.hp - finalDmg);
    hitNpc.hitFlashTimer = 0.14;
    hitNpc.lastKnownX = rayOrigin.x;
    hitNpc.lastKnownZ = rayOrigin.z;

    if (hitNpc.hpBarBg && hitNpc.hpBarFill) {
      hitNpc.hpBarBg.visible = hitNpc.hp > 0;
      const pct = Math.max(0.02, hitNpc.hp / hitNpc.maxHp);
      hitNpc.hpBarFill.scale.x = pct;
      hitNpc.hpBarFill.position.x = -(1 - pct) * 0.36;
    }

    if (hitNpc.hp > 0) {
      if (hitNpc.hostile) {
        hitNpc.alertState = 'alert';
        hitNpc.alertTimer = 9.0;
        hitNpc.stunTimer = 0;
        hitNpc.rig.root.rotation.x = 0;
        if (hitNpc.statusMesh) {
          (hitNpc.statusMesh.material as THREE.MeshBasicMaterial).color.setHex(0xd9534f);
        }
        if (hitNpc.campId) {
          this.propagateCampAlert(hitNpc.campId, rayOrigin.x, rayOrigin.z, 'alert', 34);
        }
      } else {
        hitNpc.fleeTimer = 8.0;
      }
      return {
        hit: true,
        killed: false,
        headshot,
        npcId: hitNpc.id,
        npcName: hitNpc.name,
        factionId: hitNpc.factionId,
        isCivilian: !hitNpc.hostile,
        hitPoint,
      };
    }

    // Defeated NPC (guard or peaceful NPC)
    hitNpc.alertState = 'dead';
    hitNpc.respawnTimer = hitNpc.hostile ? 115.0 : 85.0;
    hitNpc.rig.root.rotation.x = -Math.PI / 2 + 0.08;
    if (hitNpc.statusMesh) hitNpc.statusMesh.visible = false;
    if (hitNpc.hpBarBg) hitNpc.hpBarBg.visible = false;
    if (hitNpc.hostile && hitNpc.campId) {
      this.propagateCampAlert(hitNpc.campId, rayOrigin.x, rayOrigin.z, 'alert', 34);
    }

    const rewardCredits = hitNpc.hostile ? 260 + (headshot ? 90 : 0) : 0;
    const rewardAmmo = hitNpc.hostile ? 12 : 0;

    return {
      hit: true,
      killed: true,
      headshot,
      npcId: hitNpc.id,
      npcName: hitNpc.name,
      factionId: hitNpc.factionId,
      isCivilian: !hitNpc.hostile,
      rewardCredits,
      rewardAmmo,
      hitPoint,
    };
  }

  /** Explosive sphere damage (RPG-7 warheads & red fuel barrels) — kills dinosaurs and converts them into fossils! */
  damageBlastSphere(
    center: THREE.Vector3,
    radiusM: number,
    maxBlastDamage: number
  ): { hitCount: number; killedEntities: BlastKillEntity[] } {
    let hitCount = 0;
    const killedEntities: BlastKillEntity[] = [];

    // Damage intact barrels inside blast radius
    for (const b of this.barrels) {
      if (!b.intact) continue;
      const by = terrainHeightAt(b.x, b.z) + 0.56;
      if (Math.hypot(b.x - center.x, by - center.y, b.z - center.z) <= radiusM) {
        b.intact = false;
        b.mesh.visible = false;
        b.respawnTimer = 110;
      }
    }

    // Damage Dinosaurs (RPG-7 breaks armor!)
    for (const d of this.dinosaurs) {
      if (!d.alive) continue;
      const dy = d.rig.root.position.y + 1.8 * d.spec.scale;
      const dist = Math.hypot(d.x - center.x, dy - center.y, d.z - center.z);
      if (dist > radiusM + 2.4 * d.spec.scale) continue;
      const falloff = Math.max(0.35, 1 - dist / (radiusM + 3.2));
      const dmg = Math.round(maxBlastDamage * falloff);
      d.hp = Math.max(0, d.hp - dmg);
      d.hitFlashTimer = 0.22;
      hitCount++;

      const pct = Math.max(0.02, d.hp / d.maxHp);
      d.rig.hpBarFill.scale.x = pct;
      d.rig.hpBarFill.position.x = -(1 - pct) * 0.91;

      if (d.hp <= 0) {
        d.alive = false;
        d.respawnTimer = 190;
        d.rig.root.visible = false;
        this.spawnFossilFromDinosaur(d);
        killedEntities.push({
          id: d.id,
          name: d.spec.name,
          factionId: d.factionId,
          rewardCredits: d.spec.rewardCredits,
          rewardAmmo: 0,
          isDinosaur: true,
          era: d.spec.eraShort,
          plunderCampId: d.campId,
        });
      }
    }

    // Damage ALL living NPCs (guards + peaceful NPCs)
    for (const npc of this.npcs) {
      if (npc.alertState === 'dead') continue;
      const ny = npc.rig.root.position.y + 1.0;
      const dist = Math.hypot(npc.x - center.x, ny - center.y, npc.z - center.z);
      if (dist > radiusM + 0.8) continue;
      const falloff = Math.max(0.28, 1 - dist / (radiusM + 1.5));
      const dmg = Math.round(maxBlastDamage * falloff);
      npc.hp = Math.max(0, npc.hp - dmg);
      npc.hitFlashTimer = 0.18;
      hitCount++;

      if (npc.hpBarBg && npc.hpBarFill) {
        npc.hpBarBg.visible = npc.hp > 0;
        const pct = Math.max(0.02, npc.hp / npc.maxHp);
        npc.hpBarFill.scale.x = pct;
        npc.hpBarFill.position.x = -(1 - pct) * 0.36;
      }

      if (npc.hp <= 0) {
        npc.alertState = 'dead';
        npc.respawnTimer = npc.hostile ? 115.0 : 85.0;
        npc.rig.root.rotation.x = -Math.PI / 2 + 0.08;
        if (npc.statusMesh) hitNpcHideMesh(npc.statusMesh);
        if (npc.hpBarBg) npc.hpBarBg.visible = false;
        killedEntities.push({
          id: npc.id,
          name: npc.name,
          factionId: npc.factionId ?? 'red_talon',
          rewardCredits: npc.hostile ? 280 : 0,
          rewardAmmo: npc.hostile ? 14 : 0,
          isCivilian: !npc.hostile,
          plunderCampId: npc.hostile ? npc.campId : undefined,
        });
      } else if (npc.hostile) {
        npc.alertState = 'alert';
        npc.alertTimer = 9.0;
      } else {
        npc.fleeTimer = 8.0;
      }
    }

    return { hitCount, killedEntities };
  }

  /** Returns aimed dinosaur or NPC info for the HUD nameplate & geological era badge */
  getTargetedEntity(
    rayOrigin: THREE.Vector3,
    rayDir: THREE.Vector3,
    maxRange: number
  ): {
    id: string;
    name: string;
    subtitle: string;
    era?: string;
    hp: number;
    maxHp: number;
    isDinosaur: boolean;
    hostile: boolean;
  } | null {
    let bestT = maxRange;
    let found: {
      id: string;
      name: string;
      subtitle: string;
      era?: string;
      hp: number;
      maxHp: number;
      isDinosaur: boolean;
      hostile: boolean;
    } | null = null;

    for (const d of this.dinosaurs) {
      if (!d.alive) continue;
      const baseY = d.rig.root.position.y;
      const s = d.spec.scale;
      const cy = baseY + 2.0 * s;
      const ox = rayOrigin.x - d.x;
      const oy = rayOrigin.y - cy;
      const oz = rayOrigin.z - d.z;
      const proj = -(ox * rayDir.x + oy * rayDir.y + oz * rayDir.z);
      if (proj < 0 || proj > bestT) continue;
      const px = rayOrigin.x + rayDir.x * proj;
      const py = rayOrigin.y + rayDir.y * proj;
      const pz = rayOrigin.z + rayDir.z * proj;
      if (Math.hypot(px - d.x, pz - d.z) <= 2.35 * s && py >= baseY - 0.2 && py <= baseY + 4.9 * s) {
        bestT = proj;
        found = {
          id: d.id,
          name: d.spec.name,
          subtitle: `${d.spec.scientificName} · ${d.spec.diet}`,
          era: d.spec.eraShort,
          hp: Math.round(d.hp),
          maxHp: d.maxHp,
          isDinosaur: true,
          hostile: true,
        };
      }
    }

    for (const npc of this.npcs) {
      if (npc.alertState === 'dead') continue;
      const baseY = npc.rig.root.position.y;
      const cy = baseY + 1.05;
      const ox = rayOrigin.x - npc.x;
      const oy = rayOrigin.y - cy;
      const oz = rayOrigin.z - npc.z;
      const proj = -(ox * rayDir.x + oy * rayDir.y + oz * rayDir.z);
      if (proj < 0 || proj > bestT) continue;
      const px = rayOrigin.x + rayDir.x * proj;
      const py = rayOrigin.y + rayDir.y * proj;
      const pz = rayOrigin.z + rayDir.z * proj;
      if (Math.hypot(px - npc.x, pz - npc.z) <= 0.92 && py >= baseY && py <= baseY + 2.2) {
        bestT = proj;
        found = {
          id: npc.id,
          name: npc.name,
          subtitle: npc.roleLabel,
          hp: Math.round(npc.hp),
          maxHp: npc.maxHp,
          isDinosaur: false,
          hostile: npc.hostile,
        };
      }
    }

    return found;
  }

  /** Fires non-lethal defensive pulse forward; stuns hostile guards in cone & range */
  fireDefensePulse(
    originX: number,
    originY: number,
    originZ: number,
    forwardX: number,
    forwardZ: number,
    rangeM: number,
    colorHex: string,
    onStunned: (npcId: string, name: string) => void
  ): number {
    const ringGeo = new THREE.TorusGeometry(0.6, 0.08, 8, 24);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
    });
    const mesh = new THREE.Mesh(ringGeo, ringMat);
    mesh.position.set(originX + forwardX * 1.4, originY + 1.0, originZ + forwardZ * 1.4);
    this.scene.add(mesh);
    this.pulseWaves.push({ mesh, life: 0.45, maxLife: 0.45 });

    let hitCount = 0;
    const fLen = Math.max(0.001, Math.hypot(forwardX, forwardZ));
    const fx = forwardX / fLen;
    const fz = forwardZ / fLen;

    for (const npc of this.npcs) {
      if (!npc.hostile || npc.alertState === 'stunned' || npc.alertState === 'dead') continue;
      const dx = npc.x - originX;
      const dz = npc.z - originZ;
      const dist = Math.hypot(dx, dz);
      if (dist > rangeM) continue;
      const dot = dist > 0.2 ? (dx * fx + dz * fz) / dist : 1;
      if (dot > 0.2 || dist < 4.5) {
        npc.alertState = 'stunned';
        npc.stunTimer = 18.0;
        npc.attackCooldown = 2.0;
        npc.rig.root.rotation.x = -0.32;
        if (npc.statusMesh) {
          (npc.statusMesh.material as THREE.MeshBasicMaterial).color.setHex(0x7ec0ff);
        }
        hitCount++;
        onStunned(npc.id, npc.name);
      }
    }
    return hitCount;
  }

  private spawnEnemyTracer(
    fromX: number,
    fromY: number,
    fromZ: number,
    toX: number,
    toY: number,
    toZ: number,
    colorHex = 0xff5e42
  ): void {
    const start = new THREE.Vector3(fromX, fromY, fromZ);
    const end = new THREE.Vector3(toX, toY, toZ);
    const len = start.distanceTo(end);
    if (len < 0.2) return;
    const geo = new THREE.CylinderGeometry(0.025, 0.025, len, 4);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.92 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.lookAt(end);
    this.scene.add(mesh);
    this.enemyTracers.push({ mesh, life: 0.12 });
  }

  getNearestInteraction(camX: number, camZ: number): InteractionPrompt | null {
    // Priority 0: Collectable Dinosaur Fossil Bones
    for (const f of this.fossils) {
      if (f.collected) continue;
      const dist = Math.hypot(f.x - camX, f.z - camZ);
      if (dist < 5.5) {
        return {
          id: f.id,
          kind: 'dino_fossil',
          title: `استخوان فسیلی ${f.spec.name}`,
          subtitle: `دوران ${f.spec.era}`,
          actionLabel: 'برداشت فسیل و نمایش فلش‌کارت علمی',
          distance: Math.round(dist * 10) / 10,
          fossilSpeciesId: f.spec.id,
          x: f.x,
          z: f.z,
        };
      }
    }

    // Priority 1: Guarded crate or ammo crate within reach
    for (const d of this.depots) {
      if (d.collected) continue;
      const dist = Math.hypot(d.x - camX, d.z - camZ);
      if (dist < 4.6) {
        return {
          id: d.id,
          kind: d.kind,
          title: d.title,
          subtitle:
            d.kind === 'ammo_crate'
              ? `مهمات (+${d.rewardAmmo} تیر) و +${d.rewardCredits} اعتبار`
              : `پاداش: ${d.rewardCredits} اعتبار + ${d.rewardGems} گوهر نادر`,
          actionLabel: d.kind === 'ammo_crate' ? 'برداشت مهمات و کمک‌اولیه' : 'تصرف محموله کانی',
          distance: Math.round(dist * 10) / 10,
          campId: d.campId,
          x: d.x,
          z: d.z,
        };
      }
    }

    // Priority 2: Faction Camp Flagpole (replace with our own flag once camp is conquered!)
    for (let i = 0; i < FACTION_CAMPS.length; i++) {
      const c = FACTION_CAMPS[i];
      const fx = c.x + 0.5;
      const fz = c.z - 8.2;
      const dist = Math.hypot(fx - camX, fz - camZ);
      if (dist < 5.0) {
        const pal = FACTION_PALETTE[c.factionId];
        const alreadyOurs = this.capturedCampIds.has(c.id);
        const canCapture = !alreadyOurs && this.isCampCleared(c.id);
        return {
          id: `flag_${c.id}`,
          kind: 'faction_flag',
          title: alreadyOurs
            ? 'پرچم تیم ما (فتح‌شده)'
            : canCapture
              ? 'تعویض پرچم پایگاه فتح‌شده'
              : `پرچم ${pal.name}`,
          subtitle: alreadyOurs
            ? `${c.name} · تحت کنترل شماست`
            : canCapture
              ? `${c.name} · آماده نصب پرچم خودمان`
              : `${c.name} · ابتدا نگهبانان یا صندوق اصلی را فتح کنید`,
          actionLabel: alreadyOurs
            ? 'برافراشته شده'
            : canCapture
              ? 'نصب پرچم خودمان [E]'
              : 'تعویض پرچم (نیاز به فتح)',
          distance: Math.round(dist * 10) / 10,
          campId: c.id,
          x: fx,
          z: fz,
        };
      }
    }

    // Priority 3: Living Peaceful NPC dialogue
    for (const npc of this.npcs) {
      if (npc.hostile || npc.alertState === 'dead') continue;
      const dist = Math.hypot(npc.x - camX, npc.z - camZ);
      if (dist < 4.0) {
        return {
          id: npc.id,
          kind: 'npc',
          title: npc.name,
          subtitle: npc.roleLabel,
          actionLabel: 'گفتگو با فرد',
          distance: Math.round(dist * 10) / 10,
          npcId: npc.id,
        };
      }
    }

    return null;
  }

  getNpcById(id: string): WorldNpcEntity | undefined {
    return this.npcs.find((n) => n.id === id);
  }

  getDepotById(id: string): GuardedDepotDef | undefined {
    return this.depots.find((d) => d.id === id);
  }

  /** Returns live radar entities for top-right minimap (hostile guards gated by proximity/alert/scanner!) */
  getRadarEntities(
    playerX: number,
    playerZ: number,
    scannerTier: number,
    inUnderground: boolean
  ): RadarEntity[] {
    if (inUnderground) return [];
    const list: RadarEntity[] = [];

    for (const c of FACTION_CAMPS) {
      const pal = FACTION_PALETTE[c.factionId];
      const ours = this.capturedCampIds.has(c.id);
      list.push({
        id: c.id,
        kind: 'camp',
        x: c.x,
        z: c.z,
        label: ours ? 'پایگاه ما ✓' : pal.name,
        color: ours ? '#4fa287' : pal.accentHex,
      });
    }

    for (const d of this.depots) {
      if (d.collected) continue;
      const dist = Math.hypot(d.x - playerX, d.z - playerZ);
      if (dist <= 135) {
        list.push({
          id: d.id,
          kind: 'loot',
          x: d.x,
          z: d.z,
          label: d.kind === 'ammo_crate' ? 'مهمات' : 'صندوق گنج',
          color: d.kind === 'ammo_crate' ? '#6bd0b0' : '#f0c24b',
        });
      }
    }

    // Living Dinosaurs radar blips
    for (const d of this.dinosaurs) {
      if (!d.alive) continue;
      const dist = Math.hypot(d.x - playerX, d.z - playerZ);
      if (dist <= 150) {
        list.push({
          id: d.id,
          kind: 'dinosaur',
          x: d.x,
          z: d.z,
          label: `${d.spec.name} (${d.spec.eraShort})`,
          color: '#f5a623',
        });
      }
    }

    // Proximity + alert-gated hostile guard radar blips (no global omniscient wallhack!)
    const baseDetectR = 36 * (1 + (scannerTier - 1) * 0.45);
    for (const npc of this.npcs) {
      if (!npc.hostile || npc.alertState === 'dead') continue;
      const dist = Math.hypot(npc.x - playerX, npc.z - playerZ);
      const isAlerted = npc.alertState === 'alert' && dist <= 64;
      if (dist <= baseDetectR || isAlerted) {
        list.push({
          id: npc.id,
          kind: 'enemy',
          x: npc.x,
          z: npc.z,
          hostileState: npc.alertState === 'stunned' ? 'suspicious' : npc.alertState,
          color: npc.alertState === 'alert' ? '#ff4d4d' : npc.alertState === 'search' ? '#f0b840' : '#ff8c42',
        });
      }
    }

    // Friendly armed squad teammates on radar (emerald-cyan blips)
    for (const a of this.allies) {
      if (!a.alive) continue;
      list.push({
        id: a.id,
        kind: 'loot',
        x: a.x,
        z: a.z,
        label: a.name,
        color: '#38d9a9',
      });
    }

    return list;
  }

  animateFlags(elapsed: number, windStrength: number, camX = 0, camZ = 0): void {
    for (const entry of this.campFlagEntries.values()) {
      if (entry.hoistStartElapsed !== null) {
        if (entry.hoistStartElapsed < 0) entry.hoistStartElapsed = elapsed;
        const t = Math.min(1, (elapsed - entry.hoistStartElapsed) / 1.35);
        const eased = 1 - Math.pow(1 - t, 3);
        entry.flag.clothMesh.position.y = 2.05 + (entry.targetTopY - 2.05) * eased;
        if (t >= 1) entry.hoistStartElapsed = null;
      }
    }
    for (let i = 0; i < this.factionFlags.length; i++) {
      const fg = this.factionFlags[i];
      const dx = fg.group.position.x - camX;
      const dz = fg.group.position.z - camZ;
      if (dx * dx + dz * dz < 95 * 95) {
        animateFlagCloth(fg, elapsed, windStrength);
      }
    }
  }

  update(
    dt: number,
    elapsed: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    playerCrouching: boolean,
    inUnderground: boolean,
    inVehicle: boolean,
    onPlayerDamaged?: (amount: number, sourceLabel: string) => void
  ): 'calm' | 'suspicious' | 'alert' {
    // Animate shockwave effects
    for (let i = this.pulseWaves.length - 1; i >= 0; i--) {
      const pw = this.pulseWaves[i];
      pw.life -= dt;
      if (pw.life <= 0) {
        this.scene.remove(pw.mesh);
        pw.mesh.geometry.dispose();
        (pw.mesh.material as THREE.Material).dispose();
        this.pulseWaves.splice(i, 1);
        continue;
      }
      const p = 1 - pw.life / pw.maxLife;
      pw.mesh.scale.setScalar(1 + p * 14);
      (pw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.85;
    }

    // Animate enemy gunfire tracers
    for (let i = this.enemyTracers.length - 1; i >= 0; i--) {
      const tr = this.enemyTracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.mesh);
        tr.mesh.geometry.dispose();
        (tr.mesh.material as THREE.Material).dispose();
        this.enemyTracers.splice(i, 1);
      }
    }

    // Animate floating icons on unlooted crates
    for (const d of this.depots) {
      if (d.collected) continue;
      const icon = d.crateMesh.children[2];
      if (icon) {
        icon.rotation.y += dt * 1.9;
      }
    }

    // Animate spinning golden amber beacons on dropped dinosaur fossils
    for (const f of this.fossils) {
      if (f.collected) continue;
      const beacon = f.mesh.children[f.mesh.children.length - 1];
      if (beacon) {
        beacon.rotation.y += dt * 2.4;
        beacon.position.y = 1.65 + Math.sin(elapsed * 3.1) * 0.14;
      }
    }

    // Respawn destroyed explosive barrels
    for (const b of this.barrels) {
      if (b.intact) continue;
      b.respawnTimer -= dt;
      if (b.respawnTimer <= 0) {
        b.intact = true;
        b.mesh.visible = true;
      }
    }

    let highestAlert: 'calm' | 'suspicious' | 'alert' = 'calm';
    const playerGroundY = terrainHeightAt(playerX, playerZ);
    const playerAgAltitude = Math.max(0, playerY - playerGroundY);

    // Visibility-cull distant camp structures so 12 camps stay blazing smooth!
    for (let i = 0; i < this.campGroups.length; i++) {
      const cg = this.campGroups[i];
      const dx = playerX - cg.x;
      const dz = playerZ - cg.z;
      cg.group.visible = !inUnderground && dx * dx + dz * dz < 290 * 290;
    }

    // Animate & update camp Dinosaurs
    for (const d of this.dinosaurs) {
      if (!d.alive) {
        d.respawnTimer -= dt;
        if (d.respawnTimer <= 0) {
          d.alive = true;
          d.hp = d.maxHp;
          d.rig.hpBarFill.scale.x = 1;
          d.rig.hpBarFill.position.x = 0;
          d.x = d.homeX + 2;
          d.z = d.homeZ + 2;
          d.rig.root.visible = true;
        }
        continue;
      }

      const distDino = inUnderground ? 999 : Math.hypot(playerX - d.x, playerZ - d.z);
      d.rig.root.visible = distDino < 170;
      if (distDino > 155) continue;

      if (d.attackCooldown > 0) d.attackCooldown -= dt;
      if (d.hitFlashTimer > 0) {
        d.hitFlashTimer -= dt;
        d.rig.body.scale.setScalar(d.hitFlashTimer > 0 ? 1.07 : 1.0);
      } else {
        d.rig.body.scale.setScalar(1.0);
      }

      d.rig.hpBarBg.lookAt(playerX, playerGroundY + 2.4, playerZ);

      const distHome = Math.hypot(d.x - d.homeX, d.z - d.homeZ);
      let moveSpeed = 1.8;
      if (distDino < 36 && playerAgAltitude < 10 && distHome < 48) {
        highestAlert = 'alert';
        const tx = playerX - d.x;
        const tz = playerZ - d.z;
        const len = Math.max(0.01, Math.hypot(tx, tz));
        d.yaw = Math.atan2(tx, tz);
        moveSpeed = d.spec.speed;
        if (distDino > 3.6 * d.spec.scale) {
          d.x += (tx / len) * moveSpeed * dt;
          d.z += (tz / len) * moveSpeed * dt;
        } else if (d.attackCooldown <= 0) {
          d.attackCooldown = 1.65;
          onPlayerDamaged?.(inVehicle ? 8 : 16, `${d.spec.name} (${d.spec.eraShort})`);
        }
      } else {
        d.patrolAngle += dt * 0.38;
        const goalX = d.homeX + Math.cos(d.patrolAngle) * 11.5;
        const goalZ = d.homeZ + Math.sin(d.patrolAngle) * 11.5;
        const gx = goalX - d.x;
        const gz = goalZ - d.z;
        const gd = Math.hypot(gx, gz);
        if (gd > 0.5) {
          d.x += (gx / gd) * moveSpeed * dt;
          d.z += (gz / gd) * moveSpeed * dt;
          d.yaw = Math.atan2(gx, gz);
        }
      }

      const stride = Math.sin(elapsed * moveSpeed * 1.45);
      d.rig.tail.rotation.y = Math.sin(elapsed * 2.2) * 0.16;
      d.rig.head.rotation.x = Math.sin(elapsed * 1.6) * 0.08;
      for (let l = 0; l < d.rig.legs.length; l++) {
        d.rig.legs[l].rotation.x = stride * (l % 2 === 0 ? 0.38 : -0.38);
      }
      d.rig.root.position.set(d.x, terrainHeightAt(d.x, d.z), d.z);
      d.rig.root.rotation.y = d.yaw;
    }

    for (const npc of this.npcs) {
      const distPlayer = inUnderground ? 999 : Math.hypot(playerX - npc.x, playerZ - npc.z);

      // Update distant NPCs lightly, hide mesh beyond 165m for smooth FPS across 12 camps
      if (distPlayer > 165) {
        npc.rig.root.visible = false;
        if (npc.hostile) {
          if (npc.alertState === 'dead') {
            npc.respawnTimer -= dt;
            if (npc.respawnTimer <= 0) {
              npc.alertState = 'patrol';
              npc.hp = npc.maxHp;
              npc.rig.root.rotation.x = 0;
              if (npc.statusMesh) {
                npc.statusMesh.visible = true;
                (npc.statusMesh.material as THREE.MeshBasicMaterial).color.setHex(0x4fa287);
              }
            }
          } else if (npc.alertState !== 'patrol') {
            npc.alertState = 'patrol';
            npc.rig.root.rotation.x = 0;
            if (npc.statusMesh) {
              (npc.statusMesh.material as THREE.MeshBasicMaterial).color.setHex(0x4fa287);
            }
          }
        }
        continue;
      }
      npc.rig.root.visible = true;

      if (npc.hostile) {
        if (npc.attackCooldown > 0) npc.attackCooldown -= dt;
        if (npc.hitFlashTimer > 0) {
          npc.hitFlashTimer -= dt;
          npc.rig.torsoGroup.scale.setScalar(npc.hitFlashTimer > 0 ? 1.08 : 1.0);
        }
        if (npc.hpBarBg && npc.hpBarBg.visible) {
          npc.hpBarBg.lookAt(playerX, playerGroundY + 1.8, playerZ);
        }

        if (npc.alertState === 'dead') {
          npc.respawnTimer -= dt;
          if (npc.respawnTimer <= 0) {
            npc.alertState = 'patrol';
            npc.hp = npc.maxHp;
            npc.x = npc.waypoints[0].x;
            npc.z = npc.waypoints[0].z;
            npc.rig.root.rotation.x = 0;
            if (npc.statusMesh) {
              npc.statusMesh.visible = true;
              (npc.statusMesh.material as THREE.MeshBasicMaterial).color.setHex(0x4fa287);
            }
          }
          continue;
        }

        if (npc.alertState === 'stunned') {
          npc.stunTimer -= dt;
          if (npc.stunTimer <= 0) {
            npc.alertState = 'search';
            npc.alertTimer = 4.5;
            npc.rig.root.rotation.x = 0;
            if (npc.statusMesh) {
              (npc.statusMesh.material as THREE.MeshBasicMaterial).color.setHex(0xe0a854);
            }
          }
          continue;
        }

        // Vision cone + proximity awareness
        const toPlayerX = playerX - npc.x;
        const toPlayerZ = playerZ - npc.z;
        const distSafe = Math.max(0.01, distPlayer);
        const lookX = Math.sin(npc.yaw);
        const lookZ = Math.cos(npc.yaw);
        const dotLook = (toPlayerX * lookX + toPlayerZ * lookZ) / distSafe;
        const visionRange = playerCrouching && !inVehicle ? 11.0 : inVehicle ? 32.0 : 24.5;
        const canSeePlayer =
          playerAgAltitude < 18 &&
          ((dotLook > 0.22 && distPlayer < visionRange) || distPlayer < (playerCrouching ? 5.5 : 10.5));

        const distFromHome = Math.hypot(npc.x - npc.homeX, npc.z - npc.homeZ);

        if (canSeePlayer && distFromHome < 54) {
          if (npc.alertState !== 'alert') {
            npc.alertState = 'alert';
            if (npc.campId) {
              this.propagateCampAlert(npc.campId, playerX, playerZ, 'alert', 28);
            }
          }
          npc.alertTimer = 6.5;
          npc.lastKnownX = playerX;
          npc.lastKnownZ = playerZ;
          highestAlert = 'alert';
          if (npc.statusMesh) {
            (npc.statusMesh.material as THREE.MeshBasicMaterial).color.setHex(0xd9534f);
          }

          npc.yaw = Math.atan2(toPlayerX, toPlayerZ);

          // Advance until within optimal firearm standoff range (13m..21m)
          if (distPlayer > 15.5 && distFromHome < 44) {
            const step = 3.8 * dt;
            npc.x += (toPlayerX / distSafe) * step;
            npc.z += (toPlayerZ / distSafe) * step;
            animateHumanRig(npc.rig, elapsed, 3.8);
          } else {
            animateHumanRig(npc.rig, elapsed, 0);
          }

          // Aim & fire ranged shots with visual tracer
          if (npc.attackCooldown <= 0 && distPlayer < 46) {
            npc.attackCooldown = 1.65 + Math.random() * 0.45;
            const myY = terrainHeightAt(npc.x, npc.z) + 1.38;
            const spread = inVehicle ? 0.55 : 0.35;
            const hitAimX = playerX + (Math.random() - 0.5) * spread;
            const hitAimY = Math.max(playerY + 1.2, playerGroundY + 1.2);
            const hitAimZ = playerZ + (Math.random() - 0.5) * spread;
            this.spawnEnemyTracer(npc.x, myY, npc.z, hitAimX, hitAimY, hitAimZ);
            // Low-flying/on-foot/driving takes hit; high aircraft stays safer
            if (playerAgAltitude < 9) {
              const dmg = inVehicle ? 6 : 10;
              onPlayerDamaged?.(dmg, npc.name);
            }
          }
        } else if (npc.alertState === 'alert' || npc.alertState === 'search') {
          npc.alertTimer -= dt;
          if (highestAlert === 'calm') highestAlert = 'suspicious';
          if (npc.statusMesh) {
            (npc.statusMesh.material as THREE.MeshBasicMaterial).color.setHex(0xe0a854);
          }

          // Move toward lastKnown position inside camp territory, then sweep look
          const lkx = npc.lastKnownX - npc.x;
          const lkz = npc.lastKnownZ - npc.z;
          const lkDist = Math.hypot(lkx, lkz);
          if (lkDist > 3.2 && Math.hypot(npc.lastKnownX - npc.homeX, npc.lastKnownZ - npc.homeZ) < 46) {
            npc.x += (lkx / lkDist) * 2.8 * dt;
            npc.z += (lkz / lkDist) * 2.8 * dt;
            npc.yaw = Math.atan2(lkx, lkz);
            animateHumanRig(npc.rig, elapsed, 2.8);
          } else {
            npc.yaw += dt * 1.45;
            animateHumanRig(npc.rig, elapsed, 0);
          }

          if (npc.alertTimer <= 0) {
            npc.alertState = 'patrol';
            if (npc.statusMesh) {
              (npc.statusMesh.material as THREE.MeshBasicMaterial).color.setHex(0x4fa287);
            }
          }
        } else {
          // Normal patrol between camp waypoints
          const target = npc.waypoints[npc.wpIdx];
          const dx = target.x - npc.x;
          const dz = target.z - npc.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.8) {
            npc.wpIdx = (npc.wpIdx + 1) % npc.waypoints.length;
          } else {
            npc.x += (dx / d) * npc.speed * dt;
            npc.z += (dz / d) * npc.speed * dt;
            npc.yaw = Math.atan2(dx, dz);
          }
          animateHumanRig(npc.rig, elapsed, npc.speed);
        }
      } else {
        // Peaceful NPC (damageable, flees when shot, respawns when defeated)
        if (npc.hitFlashTimer > 0) {
          npc.hitFlashTimer -= dt;
          npc.rig.torsoGroup.scale.setScalar(npc.hitFlashTimer > 0 ? 1.08 : 1.0);
        }
        if (npc.hpBarBg && npc.hpBarBg.visible) {
          npc.hpBarBg.lookAt(playerX, playerGroundY + 1.8, playerZ);
        }
        if (npc.alertState === 'dead') {
          npc.respawnTimer -= dt;
          if (npc.respawnTimer <= 0) {
            npc.alertState = 'patrol';
            npc.hp = npc.maxHp;
            npc.x = npc.homeX;
            npc.z = npc.homeZ;
            npc.rig.root.rotation.x = 0;
            if (npc.hpBarBg) npc.hpBarBg.visible = false;
          }
          continue;
        }
        if ((npc.fleeTimer ?? 0) > 0) {
          npc.fleeTimer = (npc.fleeTimer ?? 0) - dt;
          const fx = npc.x - playerX;
          const fz = npc.z - playerZ;
          const fd = Math.max(0.01, Math.hypot(fx, fz));
          npc.x += (fx / fd) * 4.2 * dt;
          npc.z += (fz / fd) * 4.2 * dt;
          npc.yaw = Math.atan2(fx, fz);
          animateHumanRig(npc.rig, elapsed, 4.2);
        } else if (distPlayer < 3.6) {
          const dx = playerX - npc.x;
          const dz = playerZ - npc.z;
          npc.yaw = Math.atan2(dx, dz);
          animateHumanRig(npc.rig, elapsed, 0);
        } else {
          const target = npc.waypoints[npc.wpIdx];
          const dx = target.x - npc.x;
          const dz = target.z - npc.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.7) {
            npc.wpIdx = (npc.wpIdx + 1) % npc.waypoints.length;
          } else {
            npc.x += (dx / d) * npc.speed * dt;
            npc.z += (dz / d) * npc.speed * dt;
            npc.yaw = Math.atan2(dx, dz);
          }
          animateHumanRig(npc.rig, elapsed, npc.speed);
        }
      }

      npc.rig.root.position.set(npc.x, terrainHeightAt(npc.x, npc.z), npc.z);
      npc.rig.root.rotation.y = npc.yaw;
    }

    // === Update Armed Allied Squad (Follow Player at Comfortable 6.2m-10.5m Spacing + Combat AI) ===
    const MIN_ALLY_DIST = 6.2;
    const REDEPLOY_DIST = 48;
    for (let i = 0; i < this.allies.length; i++) {
      const a = this.allies[i];
      if (!a.alive) {
        a.respawnTimer -= dt;
        if (a.respawnTimer <= 0) {
          a.alive = true;
          a.hp = a.maxHp;
          a.x = playerX + Math.sin(a.slotAngle) * a.slotRadius;
          a.z = playerZ + Math.cos(a.slotAngle) * a.slotRadius;
          a.rig.root.visible = true;
        }
        continue;
      }

      if (inUnderground) {
        a.rig.root.visible = false;
        continue;
      }
      a.rig.root.visible = true;

      if (a.attackCooldown > 0) a.attackCooldown -= dt;

      // Gently redeploy into outer formation ring if player traveled far (e.g. truck/boat/aircraft)
      const dxP = a.x - playerX;
      const dzP = a.z - playerZ;
      const distP = Math.hypot(dxP, dzP);
      if (distP > REDEPLOY_DIST) {
        a.x = playerX + Math.sin(a.slotAngle) * a.slotRadius;
        a.z = playerZ + Math.cos(a.slotAngle) * a.slotRadius;
      }

      const targetX = playerX + Math.sin(a.slotAngle) * a.slotRadius;
      const targetZ = playerZ + Math.cos(a.slotAngle) * a.slotRadius;
      let moveX = 0;
      let moveZ = 0;
      let moveSpeed = 0;

      // Maintain respectful distance: step outward if too close to player (< 6.2m)
      if (distP < MIN_ALLY_DIST) {
        const len = Math.max(0.01, distP);
        moveX += (dxP / len) * 5.2;
        moveZ += (dzP / len) * 5.2;
      } else {
        const toSlotX = targetX - a.x;
        const toSlotZ = targetZ - a.z;
        const slotDist = Math.hypot(toSlotX, toSlotZ);
        if (slotDist > 1.8) {
          const followSpd = slotDist > 12 ? 7.4 : slotDist > 5 ? 5.6 : 3.8;
          moveX += (toSlotX / slotDist) * followSpd;
          moveZ += (toSlotZ / slotDist) * followSpd;
        }
      }

      // Pairwise teammate separation so squad stays neatly spread out
      for (let j = 0; j < this.allies.length; j++) {
        if (i === j || !this.allies[j].alive) continue;
        const o = this.allies[j];
        const sx = a.x - o.x;
        const sz = a.z - o.z;
        const sd = Math.hypot(sx, sz);
        if (sd > 0.01 && sd < 3.2) {
          moveX += (sx / sd) * (3.2 - sd) * 2.2;
          moveZ += (sz / sd) * (3.2 - sd) * 2.2;
        }
      }

      moveSpeed = Math.hypot(moveX, moveZ);
      if (moveSpeed > 0.25) {
        const clamped = Math.min(7.8, moveSpeed);
        a.x += (moveX / moveSpeed) * clamped * dt;
        a.z += (moveZ / moveSpeed) * clamped * dt;
        a.yaw = Math.atan2(moveX, moveZ);
        animateHumanRig(a.rig, elapsed, clamped);
      } else {
        animateHumanRig(a.rig, elapsed, 0);
      }

      // Combat AI: engage nearest living hostile guard or dinosaur within 48m!
      let bestGuard: WorldNpcEntity | null = null;
      let bestGuardDist = 48;
      for (const npc of this.npcs) {
        if (!npc.hostile || npc.alertState === 'dead') continue;
        const d = Math.hypot(npc.x - a.x, npc.z - a.z);
        if (d < bestGuardDist) {
          bestGuardDist = d;
          bestGuard = npc;
        }
      }

      let bestDino: WorldDinosaurEntity | null = null;
      let bestDinoDist = 48;
      if (!bestGuard) {
        for (const d of this.dinosaurs) {
          if (!d.alive) continue;
          const dist = Math.hypot(d.x - a.x, d.z - a.z);
          if (dist < bestDinoDist) {
            bestDinoDist = dist;
            bestDino = d;
          }
        }
      }

      const targetObj = bestGuard ?? bestDino;
      if (targetObj) {
        const tx = targetObj.x - a.x;
        const tz = targetObj.z - a.z;
        a.yaw = Math.atan2(tx, tz);
        // Raise right weapon arm into firing stance
        a.rig.rightArm.rotation.x = -1.18;

        if (a.attackCooldown <= 0) {
          a.attackCooldown = 0.72 + Math.random() * 0.45;
          const myY = terrainHeightAt(a.x, a.z) + 1.38;
          const ty = terrainHeightAt(targetObj.x, targetObj.z) + (bestDino ? 1.8 : 1.25);
          this.spawnEnemyTracer(a.x, myY, a.z, targetObj.x, ty, targetObj.z, 0x38f2c2);

          if (bestGuard) {
            bestGuard.hp -= 20;
            bestGuard.hitFlashTimer = 0.1;
            if (bestGuard.hpBarBg && bestGuard.hpBarFill) {
              bestGuard.hpBarBg.visible = true;
              const pct = Math.max(0.01, bestGuard.hp / bestGuard.maxHp);
              bestGuard.hpBarFill.scale.x = pct;
              bestGuard.hpBarFill.position.x = -(1 - pct) * 0.36;
            }
            if (bestGuard.alertState === 'patrol') {
              bestGuard.alertState = 'alert';
              bestGuard.alertTimer = 8;
              bestGuard.lastKnownX = a.x;
              bestGuard.lastKnownZ = a.z;
            }
            if (bestGuard.hp <= 0) {
              bestGuard.hp = 0;
              bestGuard.alertState = 'dead';
              bestGuard.respawnTimer = 45;
              bestGuard.rig.root.rotation.x = -Math.PI / 2;
              if (bestGuard.hpBarBg) bestGuard.hpBarBg.visible = false;
              if (bestGuard.statusMesh) bestGuard.statusMesh.visible = false;
            }
          } else if (bestDino) {
            bestDino.hp -= 16;
            bestDino.hitFlashTimer = 0.1;
            const pct = Math.max(0.01, bestDino.hp / bestDino.maxHp);
            bestDino.rig.hpBarFill.scale.x = pct;
            bestDino.rig.hpBarFill.position.x = -(1 - pct) * 0.65;
            if (bestDino.hp <= 0) {
              bestDino.alive = false;
              bestDino.respawnTimer = 60;
              bestDino.rig.root.visible = false;
            }
          }
        }
      }

      a.rig.root.position.set(a.x, terrainHeightAt(a.x, a.z), a.z);
      a.rig.root.rotation.y = a.yaw;
    }

    return highestAlert;
  }

  dispose(): void {
    for (const pw of this.pulseWaves) {
      this.scene.remove(pw.mesh);
      pw.mesh.geometry.dispose();
      (pw.mesh.material as THREE.Material).dispose();
    }
    this.pulseWaves.length = 0;

    for (const tr of this.enemyTracers) {
      this.scene.remove(tr.mesh);
      tr.mesh.geometry.dispose();
      (tr.mesh.material as THREE.Material).dispose();
    }
    this.enemyTracers.length = 0;
  }
}

function hitNpcHideMesh(mesh: THREE.Mesh): void {
  mesh.visible = false;
}
