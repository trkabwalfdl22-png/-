import { getDefaultCharacter } from '../data/characters';
import { MINERALS } from '../data/minerals';
import { INITIAL_MISSIONS, INITIAL_SUPPLIES } from '../data/missions';
import { DEFAULT_WEATHER } from '../game/atmosphere';
import { AIRPORT_POS, BASE_HELIPAD_POS, riverCenterX } from '../game/terrain';
import type { ExpeditionSave, FleetVehicleState, GameSettings, MineProject, VehicleKind, WeaponId, WeaponInventoryItem } from '../types/game';
import { idbClearAll, idbGet, idbPut } from './idbStorage';

const SAVE_KEY = 'geo_frontier_save_v1';
const AUTOSAVE_KEY = 'geo_frontier_autosave_v1';
const IDB_MANUAL_KEY = 'manual_slot';
const IDB_AUTO_KEY = 'auto_slot';

export const DEFAULT_SETTINGS: GameSettings = {
  mouseSensitivity: 1.0,
  invertY: false,
  masterVolume: 0.6,
  muted: false,
  graphicsQuality: 'balanced',
  daySpeedMultiplier: 1.0,
};

export function createInitialWeapons(): Record<WeaponId, WeaponInventoryItem> {
  return {
    carbine: { id: 'carbine', unlocked: true, magAmmo: 30, reserveAmmo: 150 },
    scattergun: { id: 'scattergun', unlocked: true, magAmmo: 8, reserveAmmo: 40 },
    pistol: { id: 'pistol', unlocked: true, magAmmo: 15, reserveAmmo: 60 },
    pulse: { id: 'pulse', unlocked: false, magAmmo: 60, reserveAmmo: 180 },
    rpg: { id: 'rpg', unlocked: true, magAmmo: 1, reserveAmmo: 10 },
  };
}

export function createInitialFleet(): Record<VehicleKind, FleetVehicleState> {
  return {
    truck: {
      id: 'truck',
      name: 'خودروی ۴×۴ اکتشافی IKIU',
      category: 'ground',
      unlocked: true,
      unlockCostUsd: 0,
      fuelPct: 100,
      healthPct: 100,
      cargoCount: 0,
      x: 2.5,
      z: 28,
      yaw: -0.62,
      engineOn: true,
    },
    boat: {
      id: 'boat',
      name: 'قایق پیمایش رودخانه',
      category: 'watercraft',
      unlocked: true,
      unlockCostUsd: 0,
      fuelPct: 100,
      healthPct: 100,
      cargoCount: 0,
      x: riverCenterX(18),
      z: 18,
      yaw: Math.PI,
      engineOn: true,
    },
    drone: {
      id: 'drone',
      name: 'پهپاد نقشه‌برداری هوایی',
      category: 'drone',
      unlocked: false,
      unlockCostUsd: 2800,
      fuelPct: 100,
      healthPct: 100,
      cargoCount: 0,
      x: 0,
      z: 24,
      yaw: 0,
      engineOn: true,
    },
    airplane: {
      id: 'airplane',
      name: 'هواپیمای اکتشافی IKIU-Sky',
      category: 'aircraft',
      unlocked: true,
      unlockCostUsd: 0,
      fuelPct: 100,
      healthPct: 100,
      cargoCount: 0,
      x: AIRPORT_POS.x,
      z: AIRPORT_POS.z + 32,
      yaw: Math.PI,
      engineOn: false,
    },
    helicopter: {
      id: 'helicopter',
      name: 'بالگرد تاکتیکی قزوین H-2',
      category: 'helicopter',
      unlocked: true,
      unlockCostUsd: 0,
      fuelPct: 100,
      healthPct: 100,
      cargoCount: 0,
      x: BASE_HELIPAD_POS.x,
      z: BASE_HELIPAD_POS.z,
      yaw: 0.4,
      engineOn: false,
    },
  };
}

export function createInitialMine(): MineProject {
  return {
    active: false,
    drillHoleId: null,
    siteName: 'پروژه معدنی قزوین',
    oreGradeCuPct: 0,
    oreGradeAuPpm: 0,
    oreStockpileTons: 0,
    concentrateTons: 0,
    totalExcavatedTons: 0,
    totalSoldUsd: 0,
    totalExpensesUsd: 0,
    equipment: {
      excavator: false,
      bulldozer: false,
      haulTruck: false,
      processor: false,
    },
  };
}

export function createFreshSave(): ExpeditionSave {
  return {
    version: 6,
    savedAt: new Date().toISOString(),
    slotName: 'اکسپدیشن آلفا',
    player: {
      x: -2,
      y: 0,
      z: 36,
      yaw: 0.14,
      pitch: -0.04,
    },
    day: 1,
    timeHours: 9.25,
    fundsUsd: 15000,
    rareGems: 2,
    mineralResources: {
      silicate: 4,
      copper: 2,
      iron: 2,
      sulfur: 1,
      gold: 0,
    },
    reputation: 10,
    character: getDefaultCharacter(),
    equipmentLoadout: {
      hammerTier: 1,
      scannerTier: 1,
      armorTier: 1,
      pulseBlasterTier: 0,
      backpackTier: 1,
      activeWeaponSkin: 'desert_tan',
    },
    activeWeapon: 'carbine',
    combatMode: false,
    weapons: createInitialWeapons(),
    progression: {
      level: 1,
      xp: 0,
      unlockedOutfitIds: ['outfit_exploration', 'outfit_casual'],
      museumShowcaseIds: [],
      refinedMineralIds: [],
      defeatedHostilesCount: 0,
      clearedDepotIds: [],
      capturedCampIds: [],
    },
    survival: {
      health: 100,
      energy: 100,
      hydration: 96,
      hunger: 94,
      tempC: 19,
      exposure: 10,
    },
    activeTool: 'hammer',
    samples: [],
    measurements: [],
    xrfReadings: [],
    geophysicsReadings: [],
    fieldPhotos: [],
    discoveredMineralIds: [],
    discoveredLocationIds: ['loc_base_camp', 'loc_river_dock', 'loc_alborz_airfield'],
    waypoints: [],
    drillHoles: [],
    mine: createInitialMine(),
    fleet: createInitialFleet(),
    notebook: [
      {
        id: 'nb_init',
        day: 1,
        time: '09:15',
        title: 'آغاز مأموریت اکتشافی',
        category: 'مأموریت',
        content: `ورود به پایگاه اصلی اکتشاف زمین‌شناسی IKIU. خودروی ۴×۴ در حیاط، بالگرد قزوین H-2 روی سکوی پرواز کمپ، قایق در اسکله، هواپیمای اکتشافی در فرودگاه صحرایی و ${MINERALS.length} کانی طبیعی در سراسر جهان ۲.۴ کیلومتری آماده هستند.`,
      },
    ],
    inspectedOutcropIds: [],
    visitedRegions: ['camp'],
    visitedCampFacilityIds: [],
    supplies: INITIAL_SUPPLIES.map((s) => ({ ...s, effect: s.effect ? { ...s.effect } : undefined })),
    missions: INITIAL_MISSIONS.map((m) => ({
      ...m,
      objectives: m.objectives.map((o) => ({ ...o })),
    })),
    weather: { ...DEFAULT_WEATHER },
    worldEvents: [],
    competitors: [],
    npcs: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function normalizeLoadedSave(parsed: Partial<ExpeditionSave> | null | undefined): ExpeditionSave | null {
  if (!parsed || typeof parsed !== 'object' || !parsed.player || !parsed.survival) return null;
  const fresh = createFreshSave();
  const existingMissionIds = new Set((parsed.missions || []).map((m) => m.id));
  const mergedMissions = [
    ...(parsed.missions || []),
    ...fresh.missions.filter((m) => !existingMissionIds.has(m.id)),
  ];
  const discLocs = new Set(parsed.discoveredLocationIds ?? ['loc_base_camp', 'loc_river_dock', 'loc_alborz_airfield']);
  discLocs.add('loc_alborz_airfield');

  return {
    ...fresh,
    ...parsed,
    version: 6,
    rareGems: parsed.rareGems ?? fresh.rareGems,
    mineralResources: parsed.mineralResources
      ? { ...fresh.mineralResources, ...parsed.mineralResources }
      : fresh.mineralResources,
    reputation: parsed.reputation ?? fresh.reputation,
    character: parsed.character
      ? { ...fresh.character, ...parsed.character }
      : fresh.character,
    equipmentLoadout: parsed.equipmentLoadout
      ? { ...fresh.equipmentLoadout, ...parsed.equipmentLoadout }
      : fresh.equipmentLoadout,
    activeWeapon: parsed.activeWeapon ?? fresh.activeWeapon,
    combatMode: parsed.combatMode ?? false,
    weapons: parsed.weapons
      ? {
          pistol: { ...fresh.weapons.pistol, ...(parsed.weapons.pistol || {}), unlocked: true },
          carbine: parsed.weapons.carbine?.unlocked
            ? { ...fresh.weapons.carbine, ...parsed.weapons.carbine }
            : { ...fresh.weapons.carbine },
          scattergun: parsed.weapons.scattergun?.unlocked
            ? { ...fresh.weapons.scattergun, ...parsed.weapons.scattergun }
            : { ...fresh.weapons.scattergun },
          pulse: { ...fresh.weapons.pulse, ...(parsed.weapons.pulse || {}) },
          rpg: { ...fresh.weapons.rpg, ...(parsed.weapons.rpg || {}), unlocked: true },
        }
      : fresh.weapons,
    progression: parsed.progression
      ? {
          ...fresh.progression,
          ...parsed.progression,
          unlockedOutfitIds:
            parsed.progression.unlockedOutfitIds ?? fresh.progression.unlockedOutfitIds,
          museumShowcaseIds: parsed.progression.museumShowcaseIds ?? [],
          refinedMineralIds: parsed.progression.refinedMineralIds ?? [],
          clearedDepotIds: parsed.progression.clearedDepotIds ?? [],
          capturedCampIds: parsed.progression.capturedCampIds ?? [],
        }
      : fresh.progression,
    geophysicsReadings: parsed.geophysicsReadings ?? [],
    fieldPhotos: parsed.fieldPhotos ?? [],
    discoveredMineralIds: parsed.discoveredMineralIds ?? [],
    discoveredLocationIds: Array.from(discLocs),
    waypoints: parsed.waypoints ?? [],
    drillHoles: parsed.drillHoles ?? [],
    mine: parsed.mine
      ? {
          ...fresh.mine,
          ...parsed.mine,
          equipment: { ...fresh.mine.equipment, ...(parsed.mine.equipment || {}) },
        }
      : fresh.mine,
    fleet: parsed.fleet
      ? {
          truck: { ...fresh.fleet.truck, ...(parsed.fleet.truck || {}) },
          boat: { ...fresh.fleet.boat, ...(parsed.fleet.boat || {}) },
          drone: { ...fresh.fleet.drone, ...(parsed.fleet.drone || {}) },
          airplane: { ...fresh.fleet.airplane, ...(parsed.fleet.airplane || {}) },
          helicopter: { ...fresh.fleet.helicopter, ...(parsed.fleet.helicopter || {}) },
        }
      : fresh.fleet,
    missions: mergedMissions,
    weather: parsed.weather ? { ...fresh.weather, ...parsed.weather } : fresh.weather,
    worldEvents: parsed.worldEvents ?? [],
    competitors: parsed.competitors ?? [],
    npcs: parsed.npcs ?? [],
    settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
  };
}

/** Synchronous localStorage fallback save */
export function saveExpedition(save: ExpeditionSave, slot: 'manual' | 'auto' = 'manual'): boolean {
  try {
    const payload: ExpeditionSave = {
      ...save,
      savedAt: new Date().toISOString(),
    };
    localStorage.setItem(slot === 'auto' ? AUTOSAVE_KEY : SAVE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

/** Primary async IndexedDB save with lightweight localStorage fallback */
export async function saveExpeditionAsync(
  save: ExpeditionSave,
  slot: 'manual' | 'auto' = 'manual'
): Promise<ExpeditionSave | null> {
  const payload: ExpeditionSave = {
    ...save,
    version: 6,
    savedAt: new Date().toISOString(),
  };
  const key = slot === 'auto' ? IDB_AUTO_KEY : IDB_MANUAL_KEY;
  const savedToIdb = await idbPut(key, payload);
  if (savedToIdb) {
    // Also mirror lightweight snapshot metadata if quota allows
    saveExpedition(payload, slot);
    return payload;
  }
  return saveExpedition(payload, slot) ? payload : null;
}

export function loadExpedition(slot: 'manual' | 'auto' = 'manual'): ExpeditionSave | null {
  try {
    const raw = localStorage.getItem(slot === 'auto' ? AUTOSAVE_KEY : SAVE_KEY);
    if (!raw) return null;
    return normalizeLoadedSave(JSON.parse(raw) as Partial<ExpeditionSave>);
  } catch {
    return null;
  }
}

/** Loads from IndexedDB first, automatically migrating legacy localStorage saves into IDB */
export async function loadExpeditionAsync(
  slot: 'manual' | 'auto' = 'manual'
): Promise<ExpeditionSave | null> {
  const key = slot === 'auto' ? IDB_AUTO_KEY : IDB_MANUAL_KEY;
  const fromIdb = await idbGet<Partial<ExpeditionSave>>(key);
  const normalizedIdb = normalizeLoadedSave(fromIdb);
  if (normalizedIdb) return normalizedIdb;

  const fromLocal = loadExpedition(slot);
  if (fromLocal) {
    await idbPut(key, fromLocal);
    return fromLocal;
  }
  return null;
}

export function getLatestSave(): { save: ExpeditionSave; slot: 'manual' | 'auto' } | null {
  const manual = loadExpedition('manual');
  const auto = loadExpedition('auto');
  if (manual && auto) {
    return manual.savedAt >= auto.savedAt
      ? { save: manual, slot: 'manual' }
      : { save: auto, slot: 'auto' };
  }
  if (manual) return { save: manual, slot: 'manual' };
  if (auto) return { save: auto, slot: 'auto' };
  return null;
}

export async function getLatestSaveAsync(): Promise<{
  save: ExpeditionSave;
  slot: 'manual' | 'auto';
} | null> {
  const [manual, auto] = await Promise.all([
    loadExpeditionAsync('manual'),
    loadExpeditionAsync('auto'),
  ]);
  if (manual && auto) {
    return manual.savedAt >= auto.savedAt
      ? { save: manual, slot: 'manual' }
      : { save: auto, slot: 'auto' };
  }
  if (manual) return { save: manual, slot: 'manual' };
  if (auto) return { save: auto, slot: 'auto' };
  return null;
}

export function clearSaves(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(AUTOSAVE_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function clearSavesAsync(): Promise<void> {
  clearSaves();
  await idbClearAll();
}
