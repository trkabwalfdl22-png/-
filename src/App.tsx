import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CharacterSelectModal } from './components/CharacterSelectModal';
import { EquipmentBackpack } from './components/EquipmentBackpack';
import { HUD } from './components/HUD';
import { MainMenu } from './components/MainMenu';
import { Panels } from './components/Panels';
import { GeoFlashcardModal } from './components/GeoFlashcardModal';
import { RewardModal } from './components/ShopAndMuseumPanels';
import {
  computeEquipmentStats,
  getWeaponDef,
  type UpgradeTierMeta,
  WEAPON_SKIN_CATALOG,
} from './data/equipment';
import {
  CAMP_PLUNDER_POOL,
  DINOSAUR_SPECIES,
  evaluateEconomicClass,
  getBiomeFieldRock,
  OUTCROPS,
  worldToGPS,
} from './data/geology';
import { MINERALS } from './data/minerals';
import { GeoFrontierEngine } from './game/engine';
import { sampleGeophysicsAt, simulateDrillCore } from './game/geophysics';
import { distanceToRiver, lakeDistanceFactor } from './game/terrain';
import type {
  CharacterCustomization,
  CollectedSample,
  DrillHole,
  ExpeditionSave,
  FactionId,
  FieldPhoto,
  GamePhase,
  GameSettings,
  GeologicalRegionId,
  GeophysicalReading,
  InteractionPrompt,
  LabWorkstationId,
  MapWaypoint,
  MineEquipmentState,
  MineralResources,
  Mission,
  NotebookEntry,
  OverlayPanel,
  PendingSpecimenLabel,
  PlayerSnapshot,
  RewardEvent,
  SamplePrepStage,
  StructuralMeasurement,
  ToolId,
  VehicleKind,
  WeaponId,
  WeaponSkinId,
  WorldLocation,
  XRFReading,
} from './types/game';
import {
  clearSavesAsync,
  createFreshSave,
  getLatestSaveAsync,
  loadExpedition,
  loadExpeditionAsync,
  saveExpeditionAsync,
} from './utils/saveSystem';

function formatHHMM(hours: number): string {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours % 1) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GeoFrontierEngine | null>(null);

  const initialSave = useMemo(() => createFreshSave(), []);
  const [phase, setPhase] = useState<GamePhase>('menu');
  const [panel, setPanel] = useState<OverlayPanel>('none');
  const [saveState, setSaveState] = useState<ExpeditionSave>(initialSave);
  const [prompt, setPrompt] = useState<InteractionPrompt | null>(null);
  const [toast, setToast] = useState<{
    text: string;
    tone: 'info' | 'success' | 'warn';
  } | null>(null);

  const [player, setPlayer] = useState<PlayerSnapshot>(() => {
    const startW = initialSave.weapons[initialSave.activeWeapon];
    return {
      x: initialSave.player.x,
      y: initialSave.player.y,
      z: initialSave.player.z,
      yaw: initialSave.player.yaw,
      pitch: initialSave.player.pitch,
      headingDeg: 0,
      region: 'camp',
      gps: worldToGPS(initialSave.player.x, initialSave.player.y, initialSave.player.z),
      crouching: false,
      sprinting: false,
      speed: 0,
      controlMode: 'foot',
      vehicleSpeedKmh: 0,
      vehicleFuelPct: 100,
      vehicleEngineOn: true,
      droneAltitudeM: 0,
      aircraftAltitudeM: 0,
      aircraftThrottlePct: 0,
      truckPos: { x: initialSave.fleet.truck.x, z: initialSave.fleet.truck.z },
      boatPos: { x: initialSave.fleet.boat.x, z: initialSave.fleet.boat.z },
      airplanePos: { x: initialSave.fleet.airplane.x, z: initialSave.fleet.airplane.z },
      helicopterPos: { x: initialSave.fleet.helicopter.x, z: initialSave.fleet.helicopter.z },
      weather: initialSave.weather.condition,
      combatMode: initialSave.combatMode,
      activeWeapon: initialSave.activeWeapon,
      weaponMagAmmo: startW?.magAmmo ?? 12,
      weaponMagSize: getWeaponDef(initialSave.activeWeapon).magSize,
      weaponReserveAmmo: startW?.reserveAmmo ?? 48,
      weaponReloading: false,
      weaponAiming: false,
      targetedEntity: null,
      radarEntities: [],
    };
  });

  const [saveDates, setSaveDates] = useState<{ manual: string | null; auto: string | null }>(() => ({
    manual: loadExpedition('manual')?.savedAt ?? null,
    auto: loadExpedition('auto')?.savedAt ?? null,
  }));

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadExpeditionAsync('manual'), loadExpeditionAsync('auto')]).then(([manual, auto]) => {
      if (cancelled) return;
      setSaveDates({
        manual: manual?.savedAt ?? null,
        auto: auto?.savedAt ?? null,
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const [initialLabStation, setInitialLabStation] = useState<LabWorkstationId>('registration');
  const [pendingSpecimen, setPendingSpecimen] = useState<PendingSpecimenLabel | null>(null);
  const [scanProgress, setScanProgress] = useState<{ label: string; pct: number } | null>(null);
  const [activeReward, setActiveReward] = useState<RewardEvent | null>(null);
  const [hitMarker, setHitMarker] = useState<{ killed: boolean; ts: number } | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const hitTimerRef = useRef<number | null>(null);
  const lastPulseAtRef = useRef<number>(0);
  const saveStateRef = useRef(saveState);
  saveStateRef.current = saveState;
  const playerRef = useRef(player);
  playerRef.current = player;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const panelRef = useRef(panel);
  panelRef.current = panel;
  const pendingSpecimenRef = useRef(pendingSpecimen);
  pendingSpecimenRef.current = pendingSpecimen;

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (scanTimerRef.current) window.clearInterval(scanTimerRef.current);
      if (hitTimerRef.current) window.clearTimeout(hitTimerRef.current);
    };
  }, []);

  const showToast = useCallback((text: string, tone: 'info' | 'success' | 'warn' = 'info') => {
    setToast({ text, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  const runTimedScan = useCallback(
    (label: string, durationMs: number, onComplete: () => void) => {
      if (scanTimerRef.current) window.clearInterval(scanTimerRef.current);
      const start = Date.now();
      setScanProgress({ label, pct: 0 });
      scanTimerRef.current = window.setInterval(() => {
        const pct = Math.min(100, Math.round(((Date.now() - start) / durationMs) * 100));
        setScanProgress({ label, pct });
        if (pct >= 100) {
          if (scanTimerRef.current) {
            window.clearInterval(scanTimerRef.current);
            scanTimerRef.current = null;
          }
          setScanProgress(null);
          onComplete();
        }
      }, 50);
    },
    []
  );

  const applyRewardToSave = useCallback(
    (
      base: ExpeditionSave,
      meta: {
        title: string;
        subtitle: string;
        credits?: number;
        rareGems?: number;
        xp?: number;
        resources?: Partial<MineralResources>;
        showModal?: boolean;
      }
    ): ExpeditionSave => {
      const addXp = meta.xp ?? 0;
      const nextXp = base.progression.xp + addXp;
      const nextLevel = 1 + Math.floor(nextXp / 250);
      const nextOutfits = [...base.progression.unlockedOutfitIds];
      let unlockedItemLabel: string | undefined;
      if (nextLevel >= 3 && !nextOutfits.includes('outfit_specialized')) {
        nextOutfits.push('outfit_specialized');
        unlockedItemLabel = 'پوشش تخصصی اکتشاف و حفاری';
      }
      const nextResources: MineralResources = { ...base.mineralResources };
      if (meta.resources) {
        for (const [k, v] of Object.entries(meta.resources)) {
          const rk = k as keyof MineralResources;
          nextResources[rk] = (nextResources[rk] ?? 0) + (v ?? 0);
        }
      }
      if (meta.showModal || unlockedItemLabel) {
        setActiveReward({
          id: `rw_${Date.now()}`,
          title: meta.title,
          subtitle: meta.subtitle,
          credits: meta.credits,
          rareGems: meta.rareGems,
          xp: meta.xp,
          resources: meta.resources,
          unlockedItemLabel,
        });
      }
      return {
        ...base,
        fundsUsd: base.fundsUsd + (meta.credits ?? 0),
        rareGems: base.rareGems + (meta.rareGems ?? 0),
        mineralResources: nextResources,
        progression: {
          ...base.progression,
          xp: nextXp,
          level: nextLevel,
          unlockedOutfitIds: nextOutfits,
        },
      };
    },
    []
  );

  const handleFireDefensePulse = useCallback(() => {
    if (phaseRef.current !== 'playing' || panelRef.current !== 'none') return;
    const cur = saveStateRef.current;
    if (cur.equipmentLoadout.pulseBlasterTier <= 0) {
      showToast('برای استفاده از پالس دفاعی ابتدا آن را از فروشگاه تهیه کنید.', 'warn');
      return;
    }
    const now = performance.now();
    if (now - lastPulseAtRef.current < 1500) {
      showToast('تجهیز پالس دفاعی در حال شارژ مجدد است...', 'info');
      return;
    }
    lastPulseAtRef.current = now;
    const stats = computeEquipmentStats(cur.equipmentLoadout, cur.character);
    const skinHex =
      WEAPON_SKIN_CATALOG.find((s) => s.id === cur.equipmentLoadout.activeWeaponSkin)?.hex ?? '#4fa287';
    const hits = engineRef.current?.triggerDefensePulse(stats.pulseRangeM, skinHex) ?? 0;
    if (hits > 0) {
      showToast(`موج پالس به ${hits} نگهبان رقیب برخورد کرد!`, 'success');
    } else {
      showToast('موج پالس دفاعی شلیک شد', 'info');
    }
  }, [showToast]);

  const handleFireDefensePulseRef = useRef(handleFireDefensePulse);
  handleFireDefensePulseRef.current = handleFireDefensePulse;

  /** Evaluate all 7 expedition mission stages and grant funds */
  const evaluateMissions = useCallback(
    (next: ExpeditionSave): ExpeditionSave => {
      const oreCount = next.samples.filter(
        (s) => s.category === 'کانسنگ' || s.category === 'دگرسانی'
      ).length;
      const labCount = next.samples.filter((s) => s.labAnalyzed).length;
      const hasHighGrade = next.samples.some(
        (s) => s.labAnalyzed && s.economicClass?.includes('عیار بالا')
      );
      const lensCount = next.samples.filter((s) => s.inspectedWithLens).length;

      let fundsDelta = 0;
      const newNotes: NotebookEntry[] = [];

      const missions: Mission[] = next.missions.map((m) => {
        if (m.completed) return m;
        const objectives = m.objectives.map((o) => {
          let cur = o.current;
          if (o.id === 'obj_flag') cur = next.visitedCampFacilityIds.length;
          else if (o.id === 'obj_first_sample') cur = next.samples.length;
          else if (o.id === 'obj_strike_dip') cur = next.measurements.length;
          else if (o.id === 'obj_lens') cur = Math.max(cur, lensCount);
          else if (o.id === 'obj_samples_4') cur = next.samples.length;
          else if (o.id === 'obj_regions_3') cur = next.visitedRegions.length;
          else if (o.id === 'obj_xrf_2') cur = next.xrfReadings.length;
          else if (o.id === 'obj_ore_sample') cur = oreCount;
          else if (o.id === 'obj_lab_2') cur = labCount;
          else if (o.id === 'obj_high_grade') cur = hasHighGrade ? 1 : 0;
          else if (o.id === 'obj_geo_3') cur = next.geophysicsReadings.length;
          else if (o.id === 'obj_minerals_3') cur = next.discoveredMineralIds.length;
          else if (o.id === 'obj_drill_1') cur = next.drillHoles.length;
          else if (o.id === 'obj_mine_active') cur = next.mine.active ? 1 : 0;

          const clamped = Math.min(o.target, cur);
          return { ...o, current: clamped, completed: clamped >= o.target };
        });

        const allDone = objectives.every((o) => o.completed);
        if (allDone && !m.completed) {
          fundsDelta += m.rewardFunds;
          newNotes.push({
            id: `nb_m_${m.id}`,
            day: next.day,
            time: formatHHMM(next.timeHours),
            title: `تکمیل مأموریت: ${m.title}`,
            category: 'مأموریت',
            content: `تمامی اهداف تأیید شدند. اعتبار پژوهشی عملیات تخصیص یافت: $${m.rewardFunds.toLocaleString()}.`,
          });
          showToast(`مأموریت تکمیل شد: ${m.title} (+$${m.rewardFunds.toLocaleString()})`, 'success');
        }
        return { ...m, objectives, completed: allDone };
      });

      return {
        ...next,
        fundsUsd: next.fundsUsd + fundsDelta,
        missions,
        notebook: newNotes.length > 0 ? [...newNotes, ...next.notebook] : next.notebook,
      };
    },
    [showToast]
  );

  const runGeophysicsSurvey = useCallback(
    (method: GeophysicalReading['surveyMethod']) => {
      const cur = saveStateRef.current;
      const p = playerRef.current;
      const reading = sampleGeophysicsAt(p.x, p.z, p.y, cur.day, formatHHMM(cur.timeHours), method);
      const note: NotebookEntry = {
        id: `nb_gp_${Date.now()}`,
        day: cur.day,
        time: formatHHMM(cur.timeHours),
        title: `برداشت ژئوفیزیک (${method})`,
        category: 'ژئوفیزیک',
        content: `Mag: ${reading.magNt} nT | Res: ${reading.resistivityOhmM} Ω·m | IP: ${reading.ipChargeabilityMs} mV/V — ${reading.interpretation}`,
      };
      setSaveState(
        evaluateMissions({
          ...cur,
          geophysicsReadings: [reading, ...cur.geophysicsReadings],
          notebook: [note, ...cur.notebook],
        })
      );
      showToast(`ژئوفیزیک ثبت شد: Mag ${reading.magNt} nT · IP ${reading.ipChargeabilityMs}`, 'success');
    },
    [evaluateMissions, showToast]
  );

  const collectSoilOrSediment = useCallback(
    (kind: 'خاک' | 'رسوب آبراهه‌ای') => {
      const cur = saveStateRef.current;
      const p = playerRef.current;
      const nearRiver = distanceToRiver(p.x, p.z) <= 14;
      const nearLake = lakeDistanceFactor(p.x, p.z) <= 1.25;
      if (kind === 'رسوب آبراهه‌ای' && !nearRiver && !nearLake && p.controlMode !== 'boat') {
        showToast('برای نمونه‌برداری رسوب آبراهه‌ای به رودخانه یا دریاچه نزدیک شوید یا سوار قایق شوید.', 'warn');
        return;
      }
      const gp = sampleGeophysicsAt(p.x, p.z, p.y, cur.day, formatHHMM(cur.timeHours), 'مغناطیس‌سنجی');
      const strong = gp.ipChargeabilityMs >= 26;
      const nextNum = String(cur.samples.length + 1).padStart(3, '0');
      setPendingSpecimen({
        tempId: `env_${Date.now()}`,
        outcropId: `env_${Date.now()}`,
        outcropCode: kind === 'خاک' ? 'SOIL' : 'SS',
        outcropName: kind === 'خاک' ? 'نمونه خاک سطحی' : 'رسوب فعال آبراهه',
        category: kind,
        rockName: kind === 'خاک' ? 'خاک هوازدگی صحرایی' : 'رسوب شن و سیلت آبی',
        lithology: 'آبرفتی',
        region: p.region,
        gps: p.gps,
        description:
          kind === 'خاک'
            ? 'نمونه برداشت‌شده با اوگر دستی جهت بررسی هاله‌های ژئوشیمیایی پنهان.'
            : 'نمونه الک‌شده از بستر فعال رودخانه یا دریاچه برای ردیابی کانسارهای بالادست حوضه.',
        estimatedValueUsd: strong ? 240 : 120,
        assay: {
          cuPct: strong ? 0.45 : 0.05,
          fePct: strong ? 11.2 : 3.4,
          auPpm: strong ? 0.72 : 0.04,
          agPpm: strong ? 6.5 : 0.6,
          pbPct: strong ? 0.16 : 0.02,
          znPct: strong ? 0.21 : 0.03,
          moPpm: strong ? 28 : 4,
          sio2Pct: 62.5,
          asPpm: strong ? 54 : 9,
        },
        defaultLabel: `${kind === 'خاک' ? 'خاک' : 'رسوب'} GF-${nextNum}`,
      });
      engineRef.current?.setMode('paused');
    },
    [showToast]
  );

  const handleRecordWaypoint = useCallback(() => {
    const cur = saveStateRef.current;
    const p = playerRef.current;
    const num = cur.waypoints.length + 1;
    const wp: MapWaypoint = {
      id: `wp_${Date.now()}`,
      name: `نقطه مسیر #${num}`,
      note: `ثبت‌شده با گیرنده GPS در منطقه ${p.region}`,
      gps: { ...p.gps },
      createdAtDay: cur.day,
      createdAtTime: formatHHMM(cur.timeHours),
      kind: 'waypoint',
    };
    setSaveState({
      ...cur,
      waypoints: [wp, ...cur.waypoints],
      notebook: [
        {
          id: `nb_wp_${Date.now()}`,
          day: cur.day,
          time: formatHHMM(cur.timeHours),
          title: `ثبت نقطه مسیر GPS: ${wp.name}`,
          category: 'پایگاه',
          content: `${wp.gps.lat} ${wp.gps.lon} · ارتفاع ${wp.gps.elev} متر`,
        },
        ...cur.notebook,
      ],
    });
    showToast(`نقطه مسیر «${wp.name}» روی نقشه ثبت شد`, 'success');
  }, [showToast]);

  const handleDeleteWaypoint = useCallback((id: string) => {
    setSaveState((prev) => ({
      ...prev,
      waypoints: prev.waypoints.filter((w) => w.id !== id),
    }));
    showToast('نقطه مسیر از نقشه حذف شد', 'info');
  }, [showToast]);

  const handleConfirmSpecimenLabel = useCallback(
    (customLabel: string, playerNote: string) => {
      if (!pendingSpecimen) return;
      const cur = saveStateRef.current;
      const stats = computeEquipmentStats(cur.equipmentLoadout, cur.character);
      const timeStr = formatHHMM(cur.timeHours);
      const id = `GF-${String(cur.samples.length + 1).padStart(3, '0')}`;
      const adjustedVal = pendingSpecimen.estimatedValueUsd
        ? Math.round(pendingSpecimen.estimatedValueUsd * stats.sampleValueMultiplier)
        : undefined;
      const sample: CollectedSample = {
        id,
        outcropId: pendingSpecimen.outcropId,
        outcropCode: pendingSpecimen.outcropCode,
        outcropName: pendingSpecimen.outcropName,
        category: pendingSpecimen.category,
        rockName: pendingSpecimen.rockName,
        lithology: pendingSpecimen.lithology,
        region: pendingSpecimen.region,
        gps: pendingSpecimen.gps,
        collectedAtDay: cur.day,
        collectedAtTime: timeStr,
        description: pendingSpecimen.description,
        playerNote,
        customLabel,
        registeredInLab: false,
        inspectedWithLens: pendingSpecimen.category === 'کانی',
        xrfScanned: false,
        labAnalyzed: false,
        prepStage: 'raw',
        mineralId: pendingSpecimen.mineralId,
        estimatedValueUsd: adjustedVal,
        assay: pendingSpecimen.assay,
        minerals: pendingSpecimen.minerals,
        petrographyReport: pendingSpecimen.petrographyReport,
        magneticSusceptibility: pendingSpecimen.magneticSusceptibility,
        formula: pendingSpecimen.formula,
        hardnessMohs: pendingSpecimen.hardnessMohs,
        luster: pendingSpecimen.luster,
        streak: pendingSpecimen.streak,
        era: pendingSpecimen.era,
        colorHex: pendingSpecimen.colorHex,
        accentHex: pendingSpecimen.accentHex,
        crystalHabit: pendingSpecimen.crystalHabit,
        specimenShape: pendingSpecimen.specimenShape,
        formationEnv: pendingSpecimen.formationEnv,
        dinosaurSpecies: pendingSpecimen.dinosaurSpecies,
        dinosaurEra: pendingSpecimen.dinosaurEra,
      };
      const isNewMineral =
        Boolean(pendingSpecimen.mineralId) &&
        !cur.discoveredMineralIds.includes(pendingSpecimen.mineralId!);
      const nextDisc =
        isNewMineral && pendingSpecimen.mineralId
          ? [...cur.discoveredMineralIds, pendingSpecimen.mineralId]
          : cur.discoveredMineralIds;
      const nextInsp =
        pendingSpecimen.category !== 'کانی' &&
        pendingSpecimen.category !== 'خاک' &&
        pendingSpecimen.category !== 'رسوب آبراهه‌ای' &&
        !cur.inspectedOutcropIds.includes(pendingSpecimen.outcropId)
          ? [...cur.inspectedOutcropIds, pendingSpecimen.outcropId]
          : cur.inspectedOutcropIds;
      if (pendingSpecimen.mineralId) {
        engineRef.current?.hideCollectedMinerals(nextDisc);
      }

      let updated: ExpeditionSave = {
        ...cur,
        discoveredMineralIds: nextDisc,
        inspectedOutcropIds: nextInsp,
        samples: [sample, ...cur.samples],
        notebook: [
          {
            id: `nb_s_${Date.now()}`,
            day: cur.day,
            time: timeStr,
            title: `ثبت نمونه ${id} · ${customLabel}`,
            category: 'مشاهده',
            outcropCode: pendingSpecimen.outcropCode,
            content: `${pendingSpecimen.description}${playerNote ? ` | یادداشت: ${playerNote}` : ''}`,
          },
          ...cur.notebook,
        ],
      };

      const mineralMeta = pendingSpecimen.mineralId
        ? MINERALS.find((m) => m.id === pendingSpecimen.mineralId)
        : undefined;
      if (mineralMeta && isNewMineral) {
        updated = applyRewardToSave(updated, {
          title: `کشف کانی ${mineralMeta.rarity}: ${mineralMeta.name}`,
          subtitle: `${mineralMeta.formula} در کلکسیون موزه شخصی شما ثبت شد.`,
          rareGems: mineralMeta.gemReward,
          xp: 45 + mineralMeta.gemReward * 25,
          showModal:
            mineralMeta.rarity === 'نادر' ||
            mineralMeta.rarity === 'حماسی' ||
            mineralMeta.rarity === 'افسانه‌ای',
        });
      } else {
        updated = applyRewardToSave(updated, {
          title: 'ثبت نمونه صحرایی',
          subtitle: customLabel,
          xp: 25,
        });
      }

      setSaveState(evaluateMissions(updated));
      setPendingSpecimen(null);
      if (phaseRef.current === 'playing' && panelRef.current === 'none') {
        engineRef.current?.setMode('playing');
      }
      showToast(`نمونه «${customLabel}» (${id}) در کوله‌پشتی ذخیره شد`, 'success');
    },
    [applyRewardToSave, evaluateMissions, pendingSpecimen, showToast]
  );

  const capturePhoto = useCallback(() => {
    if (!engineRef.current) return;
    const cur = saveStateRef.current;
    const p = playerRef.current;
    const dataUrl = engineRef.current.captureFieldPhoto();
    const photo: FieldPhoto = {
      id: `ph_${Date.now()}`,
      title: `عکس صحرایی #${cur.fieldPhotos.length + 1}`,
      dataUrl,
      region: p.region,
      gps: p.gps,
      day: cur.day,
      time: formatHHMM(cur.timeHours),
      note: 'ثبت‌شده با دوربین زمین‌شناسی',
    };
    setSaveState({
      ...cur,
      fieldPhotos: [photo, ...cur.fieldPhotos.slice(0, 11)], // cap localStorage size cleanly
    });
    showToast('عکس زمین‌شناسی در گزارش و آلبوم صحرایی ذخیره شد', 'success');
  }, [showToast]);

  const handleTriggerInteract = useCallback(
    (target: InteractionPrompt, tool: ToolId) => {
      const cur = saveStateRef.current;
      const timeStr = formatHHMM(cur.timeHours);

      // Direct tool actions when no world node is targeted
      if (tool === 'gps' && target.kind === 'station' && target.id.startsWith('tool_')) {
        handleRecordWaypoint();
        return;
      }
      if (tool === 'soil' && target.kind === 'station' && target.id.startsWith('tool_')) {
        collectSoilOrSediment('خاک');
        return;
      }
      if (tool === 'sediment' && target.kind === 'station' && target.id.startsWith('tool_')) {
        collectSoilOrSediment('رسوب آبراهه‌ای');
        return;
      }
      if (tool === 'camera' && target.kind === 'station' && target.id.startsWith('tool_')) {
        capturePhoto();
        return;
      }

      if (target.kind === 'underground_portal') {
        engineRef.current?.toggleUndergroundMine();
        return;
      }
      if (target.kind === 'lab_station') {
        setInitialLabStation(target.labWorkstation ?? 'registration');
        setPanel('lab');
        engineRef.current?.setMode('paused');
        return;
      }
      if (target.kind === 'dino_fossil') {
        const sp =
          DINOSAUR_SPECIES.find((d) => d.id === target.fossilSpeciesId) ?? DINOSAUR_SPECIES[0];
        engineRef.current?.collectDinoFossil(target.id);
        const nextNum = String(cur.samples.length + 1).padStart(3, '0');
        setPendingSpecimen({
          tempId: target.id,
          outcropId: sp.id,
          outcropCode: 'FOSSIL',
          outcropName: `فسیل ${sp.name}`,
          category: 'فسیل',
          rockName: `اسکلت فسیل‌شده ${sp.name}`,
          lithology: 'رسوبی',
          region: playerRef.current.region,
          gps: worldToGPS(playerRef.current.x, playerRef.current.y, playerRef.current.z),
          description: sp.fossilDescription,
          estimatedValueUsd: sp.fossilValueUsd,
          era: sp.era,
          dinosaurSpecies: sp.scientificName,
          dinosaurEra: sp.era,
          colorHex: 0xe3d8be,
          accentHex: sp.accentHex,
          specimenShape: 'fossil',
          formationEnv: sp.formationEnv,
          defaultLabel: `فسیل ${sp.name} (${sp.eraShort}) GF-${nextNum}`,
        });
        engineRef.current?.setMode('paused');
        return;
      }
      if (target.kind === 'specimen_pickup') {
        engineRef.current?.removeDroppedSpecimen(target.id);
        const nextNum = String(cur.samples.length + 1).padStart(3, '0');
        if (target.outcropId?.startsWith('biome_')) {
          const reg = target.outcropId.replace('biome_', '') as GeologicalRegionId;
          const rock = getBiomeFieldRock(reg);
          setPendingSpecimen({
            tempId: target.id,
            outcropId: rock.id,
            outcropCode: reg.slice(0, 4).toUpperCase(),
            outcropName: rock.rockName,
            category: rock.category,
            rockName: rock.rockName,
            lithology: rock.lithology,
            region: reg,
            gps: worldToGPS(playerRef.current.x, playerRef.current.y, playerRef.current.z),
            description: rock.description,
            estimatedValueUsd: rock.estimatedValueUsd,
            minerals: rock.minerals,
            formula: rock.formula,
            hardnessMohs: rock.hardnessMohs,
            luster: rock.luster,
            streak: rock.streak,
            era: rock.era,
            colorHex: rock.colorHex,
            accentHex: rock.accentHex,
            specimenShape: rock.specimenShape,
            formationEnv: rock.formationEnv,
            defaultLabel: `${rock.rockName} GF-${nextNum}`,
          });
          engineRef.current?.setMode('paused');
          return;
        }
        const oc = OUTCROPS.find((o) => o.id === target.outcropId);
        setPendingSpecimen({
          tempId: target.id,
          outcropId: oc?.id ?? target.outcropId ?? target.id,
          outcropCode: oc?.code ?? 'UG',
          outcropName: oc?.name ?? target.title,
          category: oc?.sampleCategory ?? 'کانسنگ',
          rockName: oc?.rockName ?? target.title.replace('نمونه جداشده: ', ''),
          lithology: oc?.lithology ?? 'گرمابی',
          region: oc?.region ?? playerRef.current.region,
          gps: worldToGPS(playerRef.current.x, playerRef.current.y, playerRef.current.z),
          description: oc?.fieldDescription ?? 'نمونه کانسنگ جداشده با چکش زمین‌شناسی.',
          estimatedValueUsd:
            oc?.economicRating === 'هدف عیار بالا'
              ? 780
              : oc?.economicRating === 'آنومالی متوسط'
                ? 390
                : 180,
          colorHex: oc?.colorHex,
          accentHex: oc?.accentHex,
          specimenShape: oc?.sampleCategory === 'کانسنگ' ? 'ore' : 'rock',
          minerals: oc?.minerals,
          assay: oc?.geochem,
          petrographyReport: oc?.petrographyNote,
          formationEnv: oc?.alteration,
          defaultLabel: `${oc?.rockName ?? 'نمونه معدن'} GF-${nextNum}`,
        });
        engineRef.current?.setMode('paused');
        return;
      }

      if (target.kind === 'truck') {
        engineRef.current?.enterControlMode('truck');
        return;
      }
      if (target.kind === 'dock' || target.kind === 'boat') {
        engineRef.current?.enterControlMode('boat');
        return;
      }
      if (target.kind === 'aircraft') {
        engineRef.current?.enterControlMode('airplane');
        return;
      }
      if (target.kind === 'helicopter') {
        engineRef.current?.enterControlMode('helicopter');
        return;
      }
      if (target.kind === 'garage') {
        setPanel('vehicles');
        engineRef.current?.setMode('paused');
        return;
      }
      if (target.kind === 'drill_rig') {
        setPanel('drilling');
        engineRef.current?.setMode('paused');
        return;
      }

      if (target.kind === 'npc') {
        const npc = engineRef.current?.getNpcInfo(target.npcId ?? target.id);
        if (npc) {
          showToast(`${npc.name}: ${npc.dialogue}`, 'info');
          setSaveState((prev) => ({
            ...prev,
            notebook: [
              {
                id: `nb_npc_${Date.now()}`,
                day: prev.day,
                time: timeStr,
                title: `گفتگو با ${npc.name} (${npc.roleLabel})`,
                category: 'پایگاه',
                content: npc.dialogue,
              },
              ...prev.notebook.slice(0, 40),
            ],
          }));
        }
        return;
      }

      if (target.kind === 'ammo_crate') {
        const depot = engineRef.current?.markDepotCleared(target.id);
        if (!depot) return;
        const already = cur.progression.clearedDepotIds.includes(depot.id);
        if (already) return;
        const wId = cur.activeWeapon;
        const wItem = cur.weapons[wId];
        const nextWeapons = {
          ...cur.weapons,
          [wId]: {
            ...wItem,
            reserveAmmo: wItem.reserveAmmo + depot.rewardAmmo,
          },
        };
        engineRef.current?.syncWeapons(nextWeapons, wId, cur.combatMode);
        const updated = applyRewardToSave(
          {
            ...cur,
            weapons: nextWeapons,
            survival: {
              ...cur.survival,
              health: Math.min(100, cur.survival.health + 22),
              energy: Math.min(100, cur.survival.energy + 18),
            },
            progression: {
              ...cur.progression,
              clearedDepotIds: [...cur.progression.clearedDepotIds, depot.id],
            },
          },
          {
            title: depot.title,
            subtitle: `+${depot.rewardAmmo} مهمات و +۲۲ سلامت`,
            credits: depot.rewardCredits,
            xp: 45,
          }
        );
        setSaveState(updated);
        showToast(
          `تدارکات برداشته شد: +${depot.rewardAmmo} تیر، +۲۲ سلامت و +${depot.rewardCredits} اعتبار`,
          'success'
        );
        return;
      }

      if (target.kind === 'faction_flag') {
        const campId = target.campId ?? target.id.replace('flag_', '');
        const capturedList = cur.progression.capturedCampIds ?? [];
        const alreadyOurs = capturedList.includes(campId);
        const firstVisit = !cur.visitedCampFacilityIds.includes(target.id);
        const nextVisited = firstVisit
          ? [...cur.visitedCampFacilityIds, target.id]
          : cur.visitedCampFacilityIds;

        if (alreadyOurs) {
          showToast(`پرچم تیم ما قبلاً روی «${target.subtitle.split('·')[0].trim()}» برافراشته شده است`, 'info');
          return;
        }

        const cleared = engineRef.current?.isCampCleared(campId) ?? false;
        if (!cleared) {
          let next: ExpeditionSave = {
            ...cur,
            visitedCampFacilityIds: nextVisited,
            notebook: firstVisit
              ? [
                  {
                    id: `nb_ff_${Date.now()}`,
                    day: cur.day,
                    time: timeStr,
                    title: `شناسایی ${target.title}`,
                    category: 'رقبا',
                    content: `پرچم و مختصات ${target.subtitle} شناسایی شد.`,
                  },
                  ...cur.notebook,
                ]
              : cur.notebook,
          };
          if (firstVisit) {
            next = applyRewardToSave(next, {
              title: `شناسایی ${target.title}`,
              subtitle: target.subtitle,
              credits: 200,
              xp: 45,
            });
          }
          setSaveState(evaluateMissions(next));
          showToast(
            'برای تعویض پرچم، ابتدا صندوق اصلی پایگاه را تصرف کنید یا همه نگهبانان آن را از بین ببرید',
            'warn'
          );
          return;
        }

        // Camp is conquered — lower rival flag & hoist OUR team flag!
        engineRef.current?.captureCampFlag(campId);
        const nextCaptured = [...capturedList, campId];
        const baseName = target.subtitle.split('·')[0].trim();
        let next: ExpeditionSave = {
          ...cur,
          visitedCampFacilityIds: nextVisited,
          progression: {
            ...cur.progression,
            capturedCampIds: nextCaptured,
          },
          notebook: [
            {
              id: `nb_cap_${Date.now()}`,
              day: cur.day,
              time: timeStr,
              title: `فتح پایگاه و نصب پرچم تیم ما`,
              category: 'رقبا',
              content: `پرچم رقیب در «${baseName}» پایین کشیده شد و پرچم تیم ما برافراشته گردید.`,
            },
            ...cur.notebook,
          ],
        };
        next = applyRewardToSave(next, {
          title: 'پرچم تیم ما برافراشته شد!',
          subtitle: `${baseName} اکنون تحت کنترل شماست`,
          credits: 450,
          rareGems: 1,
          xp: 90,
          showModal: true,
        });
        setSaveState(evaluateMissions(next));
        showToast(`پرچم تیم ما در «${baseName}» برافراشته شد (+۴۵۰ اعتبار)`, 'success');
        return;
      }

      if (target.kind === 'guarded_crate') {
        const depot = engineRef.current?.markDepotCleared(target.id);
        if (!depot) return;
        const already = cur.progression.clearedDepotIds.includes(depot.id);
        if (already) return;
        const plunderDrop = CAMP_PLUNDER_POOL[Math.floor(Math.random() * CAMP_PLUNDER_POOL.length)];
        const sampleId = `GF-${String(cur.samples.length + 1).padStart(3, '0')}`;
        const plunderSample: CollectedSample = {
          id: sampleId,
          outcropId: plunderDrop.id,
          outcropCode: 'LOOT',
          outcropName: depot.title,
          category: plunderDrop.category,
          rockName: plunderDrop.name,
          lithology: plunderDrop.lithology,
          region: depot.region,
          gps: worldToGPS(playerRef.current.x, playerRef.current.y, playerRef.current.z),
          collectedAtDay: cur.day,
          collectedAtTime: timeStr,
          description: plunderDrop.description,
          playerNote: `غنیمت از ${depot.title}`,
          inspectedWithLens: true,
          xrfScanned: false,
          labAnalyzed: false,
          estimatedValueUsd: plunderDrop.estimatedValueUsd,
          formula: plunderDrop.formula,
          hardnessMohs: plunderDrop.hardnessMohs,
          luster: plunderDrop.luster,
          streak: plunderDrop.streak,
          era: plunderDrop.era,
          colorHex: plunderDrop.colorHex,
          accentHex: plunderDrop.accentHex,
          crystalHabit: plunderDrop.crystalHabit,
          specimenShape: plunderDrop.specimenShape,
          formationEnv: plunderDrop.formationEnv,
        };
        const wId = cur.activeWeapon;
        const wItem = cur.weapons[wId];
        const nextWeapons = {
          ...cur.weapons,
          [wId]: {
            ...wItem,
            reserveAmmo: wItem.reserveAmmo + depot.rewardAmmo,
          },
        };
        engineRef.current?.syncWeapons(nextWeapons, wId, cur.combatMode);
        const updated = applyRewardToSave(
          {
            ...cur,
            weapons: nextWeapons,
            samples: [plunderSample, ...cur.samples],
            progression: {
              ...cur.progression,
              clearedDepotIds: [...cur.progression.clearedDepotIds, depot.id],
            },
            notebook: [
              {
                id: `nb_depot_${Date.now()}`,
                day: cur.day,
                time: timeStr,
                title: `تصرف محموله: ${depot.title}`,
                category: 'رقبا',
                content: `محموله + غنیمت «${plunderDrop.name}» با موفقیت به دست آمد (+${depot.rewardCredits} اعتبار، +${depot.rewardGems} گوهر نادر، +${depot.rewardAmmo} مهمات).`,
              },
              ...cur.notebook,
            ],
          },
          {
            title: 'محموله کانی‌های رقیب به دست آمد!',
            subtitle: `${plunderDrop.name} · به دکل پرچم بروید و پرچم تیم ما را برافرازید!`,
            credits: depot.rewardCredits,
            rareGems: depot.rewardGems,
            xp: 120,
            resources: { gold: 2, copper: 3, [plunderDrop.resourceKey]: plunderDrop.resourceAmount },
            showModal: true,
          }
        );
        setSaveState(updated);
        showToast('پایگاه فتح شد! کنار دکل پرچم بروید و با [E] پرچم تیم ما را نصب کنید', 'success');
        return;
      }

      if (target.kind === 'mineral' && target.mineralId) {
        const min = MINERALS.find((m) => m.id === target.mineralId);
        if (!min) return;
        const nextNum = String(cur.samples.length + 1).padStart(3, '0');
        setPendingSpecimen({
          tempId: min.id,
          outcropId: min.id,
          outcropCode: 'MIN',
          outcropName: min.name,
          category: 'کانی',
          rockName: min.name,
          lithology: 'گرمابی',
          region: min.hostRegion,
          gps: worldToGPS(min.x, playerRef.current.y, min.z),
          description: `${min.formula} · سختی موس: ${min.hardnessMohs} · جلا: ${min.luster}. ${min.diagnosticNote}`,
          mineralId: min.id,
          estimatedValueUsd: min.marketValueUsd,
          magneticSusceptibility: min.magnetic === 'قوی' ? 42 : min.magnetic === 'ضعیف' ? 7.5 : 0.6,
          formula: min.formula,
          hardnessMohs: min.hardnessMohs,
          luster: min.luster,
          streak: min.streak,
          colorHex: min.colorHex,
          accentHex: min.accentHex,
          crystalHabit: min.crystalHabit,
          specimenShape: 'crystal',
          formationEnv: min.habitatHint,
          defaultLabel: `${min.name} GF-${nextNum}`,
        });
        engineRef.current?.setMode('paused');
        return;
      }

      if (target.kind === 'flag' || target.kind === 'station' || target.kind === 'adit' || target.kind === 'landmark') {
        const nextVisited = cur.visitedCampFacilityIds.includes(target.id)
          ? cur.visitedCampFacilityIds
          : [...cur.visitedCampFacilityIds, target.id];
        const next: ExpeditionSave = {
          ...cur,
          visitedCampFacilityIds: nextVisited,
          notebook: cur.visitedCampFacilityIds.includes(target.id)
            ? cur.notebook
            : [
                {
                  id: `nb_${Date.now()}`,
                  day: cur.day,
                  time: timeStr,
                  title: `بازدید از ${target.title}`,
                  category: 'پایگاه',
                  content:
                    target.kind === 'flag'
                      ? 'پرچم رسمی انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره) بررسی و ثبت شد.'
                      : `${target.subtitle} در سوابق عملیات ثبت شد.`,
                },
                ...cur.notebook,
              ],
        };
        setSaveState(evaluateMissions(next));
        showToast(`${target.title} در دفترچه صحرایی ثبت شد`, 'info');
        return;
      }

      if (target.kind === 'lab') {
        setInitialLabStation('registration');
        setPanel('lab');
        engineRef.current?.setMode('paused');
        return;
      }

      if (target.kind === 'tent') {
        const next: ExpeditionSave = {
          ...cur,
          timeHours: (cur.timeHours + 4) % 24,
          day: cur.timeHours + 4 >= 24 ? cur.day + 1 : cur.day,
          survival: {
            ...cur.survival,
            energy: 100,
            health: Math.min(100, cur.survival.health + 25),
            hydration: Math.min(100, cur.survival.hydration + 15),
          },
        };
        engineRef.current?.setTimeHours(next.timeHours);
        setSaveState(next);
        showToast('استراحت در چادر صحرایی (افزایش انرژی و سلامت)', 'success');
        return;
      }

      if (target.kind === 'outcrop' && target.outcropId) {
        const oc = OUTCROPS.find((o) => o.id === target.outcropId);
        if (!oc) return;
        const nextInspected = cur.inspectedOutcropIds.includes(oc.id)
          ? cur.inspectedOutcropIds
          : [...cur.inspectedOutcropIds, oc.id];

        if (tool === 'soil') {
          collectSoilOrSediment('خاک');
        } else if (tool === 'sediment') {
          collectSoilOrSediment('رسوب آبراهه‌ای');
        } else if (tool === 'magnetometer') {
          runGeophysicsSurvey('مغناطیس‌سنجی');
        } else if (tool === 'camera') {
          capturePhoto();
        } else if (tool === 'gps') {
          handleRecordWaypoint();
        } else if (tool === 'hammer') {
          engineRef.current?.spawnDroppedSpecimen(oc.id, oc.rockName);
          setSaveState((prev) => ({
            ...prev,
            inspectedOutcropIds: prev.inspectedOutcropIds.includes(oc.id)
              ? prev.inspectedOutcropIds
              : [...prev.inspectedOutcropIds, oc.id],
          }));
          showToast('تکه سنگ جدا شد — نزدیک شوید و با [E] بردارید و برچسب‌گذاری کنید', 'success');
        } else if (tool === 'compass') {
          if (cur.measurements.some((m) => m.outcropId === oc.id)) {
            showToast(`امتداد و شیب پیش‌تر در ${oc.code} ثبت شده است`, 'info');
            return;
          }
          runTimedScan('در حال تراز کردن قطب‌نما-شیب‌سنج برانتون...', 1100, () => {
            const latest = saveStateRef.current;
            if (latest.measurements.some((m) => m.outcropId === oc.id)) return;
            const latestInsp = latest.inspectedOutcropIds.includes(oc.id)
              ? latest.inspectedOutcropIds
              : [...latest.inspectedOutcropIds, oc.id];
            const meas: StructuralMeasurement = {
              id: `STR-${latest.measurements.length + 1}`,
              outcropId: oc.id,
              outcropCode: oc.code,
              rockName: oc.rockName,
              strikeDeg: oc.strikeDeg,
              dipDeg: oc.dipDeg,
              dipDirection: oc.dipDirection,
              featureType: oc.faultZone
                ? 'صفحه گسل'
                : oc.lithology === 'گرمابی'
                  ? 'رگه کوارتز'
                  : oc.lithology === 'دگرگونی'
                    ? 'برگوارگی'
                    : 'لایه‌بندی',
              gps: worldToGPS(oc.x, playerRef.current.y, oc.z),
              recordedAtDay: latest.day,
              recordedAtTime: formatHHMM(latest.timeHours),
            };
            setSaveState(
              evaluateMissions({
                ...latest,
                inspectedOutcropIds: latestInsp,
                measurements: [meas, ...latest.measurements],
                notebook: [
                  {
                    id: `nb_str_${Date.now()}`,
                    day: latest.day,
                    time: formatHHMM(latest.timeHours),
                    title: `برداشت ساختاری · ${oc.code}`,
                    category: 'ساختاری',
                    outcropCode: oc.code,
                    content: `${meas.featureType}: امتداد ${String(oc.strikeDeg).padStart(3, '0')}° / شیب ${oc.dipDeg}° ${oc.dipDirection}.`,
                  },
                  ...latest.notebook,
                ],
              })
            );
            showToast(`قطب‌نما ثبت شد: ${String(oc.strikeDeg).padStart(3, '0')}° / ${oc.dipDeg}° ${oc.dipDirection}`, 'success');
          });
        } else if (tool === 'xrf') {
          const already = cur.xrfReadings.find((r) => r.outcropId === oc.id);
          if (already) {
            showToast(`XRF ${oc.code}: Cu ${oc.geochem.cuPct.toFixed(2)}% · Au ${oc.geochem.auPpm.toFixed(2)} ppm`, 'info');
            return;
          }
          const stats = computeEquipmentStats(cur.equipmentLoadout, cur.character);
          runTimedScan('در حال اسکن طیف‌سنجی XRF پرتابل (شبیه‌سازی علمی)...', stats.scanDurationMs, () => {
            const latest = saveStateRef.current;
            if (latest.xrfReadings.some((r) => r.outcropId === oc.id)) return;
            const latestInsp = latest.inspectedOutcropIds.includes(oc.id)
              ? latest.inspectedOutcropIds
              : [...latest.inspectedOutcropIds, oc.id];
            const summary = evaluateEconomicClass(oc.geochem);
            const reading: XRFReading = {
              id: `XRF-${latest.xrfReadings.length + 1}`,
              outcropId: oc.id,
              outcropCode: oc.code,
              rockName: oc.rockName,
              elements: { ...oc.geochem },
              anomalySummary: summary,
              recordedAtDay: latest.day,
              recordedAtTime: formatHHMM(latest.timeHours),
            };
            const scannerBonus = latest.equipmentLoadout.scannerTier >= 2 ? 120 * latest.equipmentLoadout.scannerTier : 0;
            setSaveState(
              evaluateMissions(
                applyRewardToSave(
                  {
                    ...latest,
                    inspectedOutcropIds: latestInsp,
                    samples: latest.samples.map((s) => (s.outcropId === oc.id ? { ...s, xrfScanned: true } : s)),
                    xrfReadings: [reading, ...latest.xrfReadings],
                    notebook: [
                      {
                        id: `nb_xrf_${Date.now()}`,
                        day: latest.day,
                        time: formatHHMM(latest.timeHours),
                        title: `اسکن XRF · ${oc.code}`,
                        category: 'ژئوشیمی',
                        outcropCode: oc.code,
                        content: `Cu ${oc.geochem.cuPct.toFixed(2)}%، Au ${oc.geochem.auPpm.toFixed(2)} ppm — ${summary}`,
                      },
                      ...latest.notebook,
                    ],
                  },
                  {
                    title: 'تحلیل XRF ثبت شد',
                    subtitle: oc.code,
                    credits: scannerBonus,
                    xp: 30,
                  }
                )
              )
            );
            showToast(`XRF ${oc.code}: Cu ${oc.geochem.cuPct.toFixed(2)}% · Au ${oc.geochem.auPpm.toFixed(2)}`, 'success');
          });
        } else if (tool === 'lens') {
          let next = evaluateMissions({
            ...cur,
            inspectedOutcropIds: nextInspected,
            samples: cur.samples.map((s) => (s.outcropId === oc.id ? { ...s, inspectedWithLens: true } : s)),
            notebook: [
              {
                id: `nb_lens_${Date.now()}`,
                day: cur.day,
                time: timeStr,
                title: `بررسی با ذره‌بین ۱۰× · ${oc.code}`,
                category: 'مشاهده',
                outcropCode: oc.code,
                content: `${oc.rockName} — ${oc.grainSize}؛ ${oc.texture}. ${oc.mineralizationHint}`,
              },
              ...cur.notebook,
            ],
          });
          next = {
            ...next,
            missions: next.missions.map((m) =>
              m.id === 'm2_structural'
                ? { ...m, objectives: m.objectives.map((o) => (o.id === 'obj_lens' ? { ...o, current: 1, completed: true } : o)) }
                : m
            ),
          };
          setSaveState(evaluateMissions(next));
          showToast(`${oc.rockName}: ${oc.grainSize}`, 'info');
        }
      }
    },
    [applyRewardToSave, capturePhoto, collectSoilOrSediment, evaluateMissions, handleRecordWaypoint, runGeophysicsSurvey, runTimedScan, showToast]
  );

  const handleTriggerInteractRef = useRef(handleTriggerInteract);
  handleTriggerInteractRef.current = handleTriggerInteract;

  // Mount isolated WebGL engine ONCE
  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new GeoFrontierEngine(mountRef.current, {
      onInteractPrompt: (p) => setPrompt(p),
      onActionResult: (msg, tone) => showToast(msg, tone),
      onTriggerInteract: (t, tool) => handleTriggerInteractRef.current(t, tool),
      onVehicleTick: (kind, fuelPct, healthPct, x, z, yaw, engineOn) => {
        setSaveState((prev) => ({
          ...prev,
          fleet: {
            ...prev.fleet,
            [kind]: {
              ...prev.fleet[kind],
              fuelPct,
              healthPct,
              x,
              z,
              yaw: yaw ?? prev.fleet[kind].yaw,
              engineOn: engineOn ?? prev.fleet[kind].engineOn,
            },
          },
        }));
      },
      onDiscoverLocation: (loc: WorldLocation) => {
        setSaveState((prev) => {
          if (prev.discoveredLocationIds.includes(loc.id)) return prev;
          return {
            ...prev,
            discoveredLocationIds: [...prev.discoveredLocationIds, loc.id],
            notebook: [
              {
                id: `nb_loc_${Date.now()}`,
                day: prev.day,
                time: formatHHMM(prev.timeHours),
                title: `کشف موقعیت جدید: ${loc.name}`,
                category: 'پایگاه',
                content: loc.description,
              },
              ...prev.notebook,
            ],
          };
        });
        showToast(`موقعیت جدید کشف شد: ${loc.name}`, 'success');
      },
      onPlayerDamaged: (amount, sourceLabel) => {
        const cur = saveStateRef.current;
        const stats = computeEquipmentStats(cur.equipmentLoadout, cur.character);
        const finalDmg = Math.max(4, Math.round(amount * stats.damageMultiplier));
        const nextHealth = cur.survival.health - finalDmg;
        if (nextHealth <= 0) {
          engineRef.current?.teleportTo(-2, 36, 0.14);
          setSaveState((prev) => ({
            ...prev,
            survival: { ...prev.survival, health: 55, energy: 70 },
          }));
          showToast('آسیب شدید! تیم امداد پایگاه شما را به کمپ اصلی برگرداند.', 'warn');
        } else {
          setSaveState((prev) => ({
            ...prev,
            survival: { ...prev.survival, health: Math.max(0, prev.survival.health - finalDmg) },
          }));
          showToast(`برخورد با ${sourceLabel} (-${finalDmg} سلامت)`, 'warn');
        }
      },
      onHostileStunned: (_npcId, name) => {
        setSaveState((prev) => {
          const updated = applyRewardToSave(
            {
              ...prev,
              progression: {
                ...prev.progression,
                defeatedHostilesCount: prev.progression.defeatedHostilesCount + 1,
              },
            },
            {
              title: 'خنثی‌سازی موقت نگهبان',
              subtitle: name,
              credits: 80,
              xp: 45,
            }
          );
          return updated;
        });
        showToast(`نگهبان ${name} موقتاً از کار افتاد (+۸۰ اعتبار)`, 'success');
      },
      onWeaponStateTick: (weaponId, magAmmo, reserveAmmo) => {
        setSaveState((prev) => ({
          ...prev,
          activeWeapon: weaponId,
          weapons: {
            ...prev.weapons,
            [weaponId]: {
              ...prev.weapons[weaponId],
              magAmmo,
              reserveAmmo,
            },
          },
        }));
      },
      onCombatModeChanged: (combatMode, weaponId) => {
        setSaveState((prev) => ({
          ...prev,
          combatMode,
          activeWeapon: weaponId,
        }));
      },
      onHitMarker: (killed) => {
        setHitMarker({ killed, ts: Date.now() });
        if (hitTimerRef.current) window.clearTimeout(hitTimerRef.current);
        hitTimerRef.current = window.setTimeout(() => setHitMarker(null), 190);
      },
      onEnemyDefeated: (_npcId, name, _factionId: FactionId, rewardCredits, rewardAmmo, meta) => {
        if (meta?.isCivilian) {
          showToast(`${name} از پای درآمد (شخصیت غیرنظامی — پس از مدتی بازمی‌گردد)`, 'warn');
          return;
        }
        if (meta?.isDinosaur) {
          setSaveState((prev) =>
            applyRewardToSave(
              {
                ...prev,
                progression: {
                  ...prev.progression,
                  defeatedHostilesCount: prev.progression.defeatedHostilesCount + 1,
                },
              },
              {
                title: `شکار دایناسور ${meta.era ?? ''}!`,
                subtitle: `${name} با آرپی‌جی به استخوان فسیلی تبدیل شد`,
                credits: rewardCredits,
                xp: 180,
                rareGems: 1,
              }
            )
          );
          return;
        }

        // Rival faction guard defeated — plunder a mineral/rock specimen directly!
        const plunderDrop = CAMP_PLUNDER_POOL[Math.floor(Math.random() * CAMP_PLUNDER_POOL.length)];
        setSaveState((prev) => {
          const wId = prev.activeWeapon;
          const wItem = prev.weapons[wId];
          const nextWeapons = {
            ...prev.weapons,
            [wId]: {
              ...wItem,
              reserveAmmo: wItem.reserveAmmo + rewardAmmo,
            },
          };
          const sampleId = `GF-${String(prev.samples.length + 1).padStart(3, '0')}`;
          const plunderSample: CollectedSample = {
            id: sampleId,
            outcropId: plunderDrop.id,
            outcropCode: 'LOOT',
            outcropName: `غنیمت از ${name}`,
            category: plunderDrop.category,
            rockName: plunderDrop.name,
            lithology: plunderDrop.lithology,
            region: playerRef.current.region,
            gps: worldToGPS(playerRef.current.x, playerRef.current.y, playerRef.current.z),
            collectedAtDay: prev.day,
            collectedAtTime: formatHHMM(prev.timeHours),
            description: plunderDrop.description,
            playerNote: `مصادره‌شده در درگیری با ${name}`,
            inspectedWithLens: true,
            xrfScanned: false,
            labAnalyzed: false,
            estimatedValueUsd: plunderDrop.estimatedValueUsd,
            formula: plunderDrop.formula,
            hardnessMohs: plunderDrop.hardnessMohs,
            luster: plunderDrop.luster,
            streak: plunderDrop.streak,
            era: plunderDrop.era,
            colorHex: plunderDrop.colorHex,
            accentHex: plunderDrop.accentHex,
            crystalHabit: plunderDrop.crystalHabit,
            specimenShape: plunderDrop.specimenShape,
            formationEnv: plunderDrop.formationEnv,
          };
          engineRef.current?.syncWeapons(nextWeapons, wId, prev.combatMode);
          return applyRewardToSave(
            {
              ...prev,
              weapons: nextWeapons,
              samples: [plunderSample, ...prev.samples],
              progression: {
                ...prev.progression,
                defeatedHostilesCount: prev.progression.defeatedHostilesCount + 1,
              },
            },
            {
              title: 'نگهبان متخاصم زمین‌گیر شد',
              subtitle: `${name} · غنیمت: ${plunderDrop.name}`,
              credits: rewardCredits,
              resources: { [plunderDrop.resourceKey]: plunderDrop.resourceAmount },
              xp: 65,
            }
          );
        });
        showToast(
          `${name} خنثی شد · غنیمت: ${plunderDrop.name} (+${rewardCredits} اعتبار، +${rewardAmmo} تیر)`,
          'success'
        );
      },
      onHudTick: (snap) => {
        setPlayer(snap);
        const cur = saveStateRef.current;
        if (!cur.visitedRegions.includes(snap.region)) {
          setSaveState((prev) =>
            prev.visitedRegions.includes(snap.region)
              ? prev
              : evaluateMissions({
                  ...prev,
                  visitedRegions: [...prev.visitedRegions, snap.region as GeologicalRegionId],
                })
          );
        }
      },
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [applyRewardToSave, evaluateMissions, showToast]);

  // Day/Night clock & survival ticker
  useEffect(() => {
    if (phase !== 'playing' || panel !== 'none') return;
    const id = window.setInterval(() => {
      setSaveState((prev) => {
        const stats = computeEquipmentStats(prev.equipmentLoadout, prev.character);
        const dtHours = 0.04 * prev.settings.daySpeedMultiplier;
        const nextHours = (prev.timeHours + dtHours) % 24;
        const nextDay = prev.timeHours + dtHours >= 24 ? prev.day + 1 : prev.day;
        engineRef.current?.setTimeHours(nextHours);
        const moving = playerRef.current.speed > 0.6;
        const rawDrain = playerRef.current.controlMode !== 'foot' ? -0.25 : playerRef.current.sprinting ? 0.52 : moving ? 0.14 : -0.35;
        const drain = rawDrain > 0 ? rawDrain * stats.staminaDrainMultiplier : rawDrain;
        return {
          ...prev,
          day: nextDay,
          timeHours: nextHours,
          survival: {
            ...prev.survival,
            hydration: Math.max(0, prev.survival.hydration - (moving ? 0.16 : 0.06) * stats.staminaDrainMultiplier),
            hunger: Math.max(0, prev.survival.hunger - 0.09),
            energy: Math.max(10, Math.min(100, prev.survival.energy - drain)),
            tempC: 14 + Math.sin(((nextHours - 8) / 24) * Math.PI * 2) * 9 - Math.max(0, (playerRef.current.y - 2) * 0.25),
          },
        };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, panel]);

  // Auto-save every 25 seconds via IndexedDB
  useEffect(() => {
    if (phase !== 'playing') return;
    const id = window.setInterval(() => {
      const p = playerRef.current;
      const snap: ExpeditionSave = { ...saveStateRef.current, player: { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch } };
      saveExpeditionAsync(snap, 'auto').then((saved) => {
        if (saved) setSaveDates((d) => ({ ...d, auto: saved.savedAt }));
      });
    }, 25000);
    return () => window.clearInterval(id);
  }, [phase]);

  // Global keyboard shortcuts (1-9 tools + overlays)
  useEffect(() => {
    const toolMap: Record<string, ToolId> = {
      Digit1: 'hammer',
      Digit2: 'compass',
      Digit3: 'xrf',
      Digit4: 'lens',
      Digit5: 'soil',
      Digit6: 'sediment',
      Digit7: 'magnetometer',
      Digit8: 'camera',
      Digit9: 'gps',
    };
    const toggleOverlay = (target: OverlayPanel) => {
      if (panelRef.current === target) {
        setPanel('none');
        if (phaseRef.current === 'playing') engineRef.current?.setMode('playing');
      } else {
        setPanel(target);
        engineRef.current?.setMode('paused');
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (phaseRef.current === 'menu') return;
      if (e.code === 'Escape') {
        e.preventDefault();
        if (pendingSpecimenRef.current) {
          setPendingSpecimen(null);
          if (phaseRef.current === 'playing' && panelRef.current === 'none') {
            engineRef.current?.setMode('playing');
          }
        } else if (panelRef.current !== 'none') {
          setPanel('none');
          if (phaseRef.current === 'playing') engineRef.current?.setMode('playing');
        } else if (phaseRef.current === 'playing') {
          setPhase('paused');
          engineRef.current?.setMode('paused');
        } else {
          setPhase('playing');
          engineRef.current?.setMode('playing');
        }
        return;
      }
      if (toolMap[e.code]) {
        const t = toolMap[e.code];
        engineRef.current?.setTool(t);
        setSaveState((s) => ({ ...s, activeTool: t }));
      } else if (e.code === 'Tab' || e.code === 'KeyB') {
        e.preventDefault();
        toggleOverlay('backpack');
      } else if (e.code === 'KeyM') toggleOverlay('map');
      else if (e.code === 'KeyI') toggleOverlay('notebook');
      else if (e.code === 'KeyJ') toggleOverlay('missions');
      else if (e.code === 'KeyL') {
        setInitialLabStation('registration');
        toggleOverlay('lab');
      } else if (e.code === 'KeyG') toggleOverlay('geophysics');
      else if (e.code === 'KeyK') toggleOverlay('drilling');
      else if (e.code === 'KeyQ') handleFireDefensePulseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const startWithSave = (s: ExpeditionSave) => {
    setSaveState(s);
    setPanel('none');
    setPendingSpecimen(null);
    setActiveReward(null);
    setPhase('playing');
    const eng = engineRef.current;
    if (eng) {
      eng.setSettings(s.settings);
      eng.setTool(s.activeTool);
      eng.syncWeapons(s.weapons, s.activeWeapon, s.combatMode);
      eng.setScannerTier(s.equipmentLoadout.scannerTier);
      eng.setTimeHours(s.timeHours);
      eng.setWeather(s.weather);
      eng.setPlayerCharacterVisual(s.character);
      eng.setPlayerTransform(s.player.x, s.player.z, s.player.yaw, s.player.pitch);
      eng.setFleetState(
        'truck',
        s.fleet.truck.fuelPct,
        s.fleet.truck.healthPct,
        s.fleet.truck.x,
        s.fleet.truck.z,
        s.fleet.truck.yaw,
        s.fleet.truck.engineOn
      );
      eng.setFleetState(
        'boat',
        s.fleet.boat.fuelPct,
        s.fleet.boat.healthPct,
        s.fleet.boat.x,
        s.fleet.boat.z,
        s.fleet.boat.yaw,
        s.fleet.boat.engineOn
      );
      eng.setFleetState(
        'airplane',
        s.fleet.airplane.fuelPct,
        s.fleet.airplane.healthPct,
        s.fleet.airplane.x,
        s.fleet.airplane.z,
        s.fleet.airplane.yaw,
        s.fleet.airplane.engineOn
      );
      eng.setFleetState(
        'helicopter',
        s.fleet.helicopter.fuelPct,
        s.fleet.helicopter.healthPct,
        s.fleet.helicopter.x,
        s.fleet.helicopter.z,
        s.fleet.helicopter.yaw,
        s.fleet.helicopter.engineOn
      );
      eng.hideCollectedMinerals(s.discoveredMineralIds);
      eng.setDiscoveredLocations(s.discoveredLocationIds);
      eng.syncDrillRigs(s.drillHoles);
      eng.syncClearedDepots(s.progression.clearedDepotIds);
      eng.syncCapturedCamps(s.progression.capturedCampIds ?? []);
      eng.setMode('playing');
    }
  };

  // --- Lab & Supply actions ---
  const handleUseSupply = (id: string) => {
    const cur = saveStateRef.current;
    const item = cur.supplies.find((s) => s.id === id);
    if (!item || item.quantity <= 0 || !item.effect) return;
    setSaveState({
      ...cur,
      supplies: cur.supplies.map((s) => (s.id === id ? { ...s, quantity: s.quantity - 1 } : s)),
      survival: {
        ...cur.survival,
        health: Math.min(100, cur.survival.health + (item.effect.health ?? 0)),
        energy: Math.min(100, cur.survival.energy + (item.effect.energy ?? 0)),
        hydration: Math.min(100, cur.survival.hydration + (item.effect.hydration ?? 0)),
        hunger: Math.min(100, cur.survival.hunger + (item.effect.hunger ?? 0)),
      },
    });
    showToast(`${item.name} مصرف شد`, 'success');
  };

  const handleRegisterSample = (sampleId: string) => {
    setSaveState((prev) => ({
      ...prev,
      samples: prev.samples.map((s) => (s.id === sampleId ? { ...s, registeredInLab: true } : s)),
    }));
    showToast(`نمونه ${sampleId} در دفتر آزمایشگاه پذیرش و ثبت شد`, 'success');
  };

  const handlePrepSample = (sampleId: string, stage: SamplePrepStage) => {
    const cost = stage === 'thin_section' ? 75 : 40;
    const cur = saveStateRef.current;
    if (cur.fundsUsd < cost) { showToast('بودجه کافی نیست', 'warn'); return; }
    setSaveState({
      ...cur,
      fundsUsd: cur.fundsUsd - cost,
      samples: cur.samples.map((s) => (s.id === sampleId ? { ...s, prepStage: stage } : s)),
    });
    showToast(stage === 'thin_section' ? 'مقطع نازک ۳۰ میکرونی آماده شد' : 'پودر همگن نمونه آماده شد', 'success');
  };

  const handleAnalyzeSample = (sampleId: string) => {
    const cur = saveStateRef.current;
    if (cur.fundsUsd < 200) { showToast('بودجه کافی نیست ($200 لازم است)', 'warn'); return; }
    const target = cur.samples.find((s) => s.id === sampleId);
    if (!target) return;
    const oc = OUTCROPS.find((o) => o.id === target.outcropId);
    const assay = target.assay ?? oc?.geochem ?? { cuPct: 0.12, fePct: 5.4, auPpm: 0.15, agPpm: 2.2, pbPct: 0.04, znPct: 0.06, moPpm: 11, sio2Pct: 62, asPpm: 16 };
    const econ = evaluateEconomicClass(assay);
    const val = Math.max(target.estimatedValueUsd ?? 160, econ.includes('عیار بالا') ? 950 : econ.includes('قابل توجه') ? 450 : 190);
    setSaveState(
      evaluateMissions({
        ...cur,
        fundsUsd: cur.fundsUsd - 200,
        samples: cur.samples.map((s) =>
          s.id === sampleId
            ? {
                ...s,
                labAnalyzed: true,
                assay: { ...assay },
                minerals: oc?.minerals.map((m) => ({ ...m })) ?? s.minerals,
                petrographyReport: oc?.petrographyNote ?? s.description,
                economicClass: econ,
                estimatedValueUsd: val,
              }
            : s
        ),
      })
    );
    showToast(`آنالیز XRF کامل شد: ${econ}`, 'success');
  };

  const handleMagneticTest = (sampleId: string) => {
    const cur = saveStateRef.current;
    const target = cur.samples.find((s) => s.id === sampleId);
    if (!target) return;
    const susc = target.magneticSusceptibility ?? (target.rockName.includes('بازالت') || target.rockName.includes('مگنتیت') ? 28.4 : target.rockName.includes('اسکارن') || target.rockName.includes('گوسان') ? 11.2 : 1.4);
    setSaveState({
      ...cur,
      samples: cur.samples.map((s) =>
        s.id === sampleId ? { ...s, magneticTestDone: true, magneticSusceptibility: susc } : s
      ),
    });
    showToast(`پذیرفتاری مغناطیسی: ${susc.toFixed(2)} × 10⁻³ SI`, 'info');
  };

  const handleInspectMicroscope = (sampleId: string) => {
    const cur = saveStateRef.current;
    if (cur.fundsUsd < 60) { showToast('بودجه کافی نیست', 'warn'); return; }
    setSaveState({
      ...cur,
      fundsUsd: cur.fundsUsd - 60,
      samples: cur.samples.map((s) => (s.id === sampleId ? { ...s, microscopeInspected: true } : s)),
    });
    showToast('بررسی پتروگرافی مقطع نازک تکمیل شد', 'success');
  };

  const handleSellSample = (sampleId: string) => {
    const cur = saveStateRef.current;
    const target = cur.samples.find((s) => s.id === sampleId);
    if (!target || target.sold) return;
    const price = target.estimatedValueUsd ?? 180;
    setSaveState({
      ...cur,
      fundsUsd: cur.fundsUsd + price,
      samples: cur.samples.map((s) => (s.id === sampleId ? { ...s, sold: true } : s)),
    });
    showToast(`نمونه ${target.id} به ارزش $${price} فروخته شد`, 'success');
  };

  // --- Fleet actions ---
  const handleUnlockVehicle = (kind: VehicleKind) => {
    const cur = saveStateRef.current;
    const v = cur.fleet[kind];
    if (cur.fundsUsd < v.unlockCostUsd) { showToast('بودجه برای خرید کافی نیست', 'warn'); return; }
    setSaveState({
      ...cur,
      fundsUsd: cur.fundsUsd - v.unlockCostUsd,
      fleet: { ...cur.fleet, [kind]: { ...v, unlocked: true } },
    });
    showToast(`${v.name} فعال شد!`, 'success');
  };

  const handleServiceVehicle = (kind: VehicleKind) => {
    const cost = kind === 'drone' ? 40 : 80;
    const cur = saveStateRef.current;
    if (cur.fundsUsd < cost) { showToast('بودجه کافی نیست', 'warn'); return; }
    engineRef.current?.setFleetState(kind, 100, 100);
    setSaveState({
      ...cur,
      fundsUsd: cur.fundsUsd - cost,
      fleet: { ...cur.fleet, [kind]: { ...cur.fleet[kind], fuelPct: 100, healthPct: 100 } },
    });
    showToast(kind === 'drone' ? 'باتری پهپاد شارژ کامل شد' : 'سوخت‌گیری و تعمیر کامل انجام شد', 'success');
  };

  // --- Drilling & Mining actions ---
  const handleDrillBorehole = (depthM: number, azimuthDeg: number, dipDeg: number) => {
    const cur = saveStateRef.current;
    const cost = Math.round(600 + depthM * 8);
    if (cur.fundsUsd < cost) { showToast(`بودجه کافی نیست ($${cost} لازم است)`, 'warn'); return; }
    const p = playerRef.current;
    const sim = simulateDrillCore(p.x, p.z, depthM);
    const hole: DrillHole = {
      id: `dh_${Date.now()}`,
      code: `BH-${String(cur.drillHoles.length + 1).padStart(2, '0')}`,
      name: `گمانه ${p.region}`,
      x: Math.round(p.x * 10) / 10,
      z: Math.round(p.z * 10) / 10,
      gps: p.gps,
      depthM,
      azimuthDeg,
      dipDeg,
      costUsd: cost,
      completedAtDay: cur.day,
      intervals: sim.intervals,
      avgCuPct: sim.avgCuPct,
      avgAuPpm: sim.avgAuPpm,
      estimatedTons: sim.estimatedTons,
      economicStatus: sim.economicStatus,
      logged: true,
    };
    const nextHoles = [hole, ...cur.drillHoles];
    engineRef.current?.syncDrillRigs(nextHoles);
    setSaveState(
      evaluateMissions({
        ...cur,
        fundsUsd: cur.fundsUsd - cost,
        drillHoles: nextHoles,
        notebook: [
          {
            id: `nb_dh_${Date.now()}`,
            day: cur.day,
            time: formatHHMM(cur.timeHours),
            title: `اتمام حفاری ${hole.code}`,
            category: 'حفاری',
            content: `عمق ${depthM}m · وضعیت: ${sim.economicStatus} · Cu ${sim.avgCuPct}% · Au ${sim.avgAuPpm} g/t`,
          },
          ...cur.notebook,
        ],
      })
    );
    showToast(`چاه ${hole.code} حفر شد — نتیجه: ${sim.economicStatus}`, sim.economicStatus === 'ذخیره قابل استخراج' ? 'success' : 'info');
  };

  const handleActivateMine = (holeId: string) => {
    const cur = saveStateRef.current;
    const hole = cur.drillHoles.find((h) => h.id === holeId);
    if (!hole) return;
    setSaveState(
      evaluateMissions({
        ...cur,
        mine: {
          ...cur.mine,
          active: true,
          drillHoleId: hole.id,
          siteName: `معدن ${hole.code}`,
          oreGradeCuPct: hole.avgCuPct,
          oreGradeAuPpm: hole.avgAuPpm,
        },
      })
    );
    showToast(`معدن روی ذخیره ${hole.code} راه‌اندازی شد!`, 'success');
  };

  const handleBuyMineEquip = (key: keyof MineEquipmentState, cost: number, label: string) => {
    const cur = saveStateRef.current;
    if (cur.fundsUsd < cost) { showToast('بودجه کافی نیست', 'warn'); return; }
    setSaveState({
      ...cur,
      fundsUsd: cur.fundsUsd - cost,
      mine: {
        ...cur.mine,
        totalExpensesUsd: cur.mine.totalExpensesUsd + cost,
        equipment: { ...cur.mine.equipment, [key]: true },
      },
    });
    showToast(`${label} در معدن مستقر شد`, 'success');
  };

  const handleMineAction = (action: 'excavate' | 'process' | 'sell') => {
    const cur = saveStateRef.current;
    const m = cur.mine;
    const bonus = (m.equipment.excavator ? 12 : 0) + (m.equipment.bulldozer ? 8 : 0) + (m.equipment.haulTruck ? 14 : 0);
    if (action === 'excavate') {
      if (cur.fundsUsd < 320) { showToast('بودجه کافی نیست', 'warn'); return; }
      const tons = 18 + bonus;
      setSaveState({
        ...cur,
        fundsUsd: cur.fundsUsd - 320,
        mine: { ...m, oreStockpileTons: m.oreStockpileTons + tons, totalExcavatedTons: m.totalExcavatedTons + tons, totalExpensesUsd: m.totalExpensesUsd + 320 },
      });
      showToast(`${tons} تن کانسنگ استخراج شد`, 'success');
    } else if (action === 'process') {
      if (cur.fundsUsd < 180 || m.oreStockpileTons < 10) return;
      const used = Math.min(m.oreStockpileTons, m.equipment.processor ? 30 : 14);
      const conc = Math.round(used * (m.equipment.processor ? 0.35 : 0.22) * 10) / 10;
      setSaveState({
        ...cur,
        fundsUsd: cur.fundsUsd - 180,
        mine: { ...m, oreStockpileTons: m.oreStockpileTons - used, concentrateTons: Math.round((m.concentrateTons + conc) * 10) / 10, totalExpensesUsd: m.totalExpensesUsd + 180 },
      });
      showToast(`${conc} تن کنسانتره فرآوری شد`, 'success');
    } else if (action === 'sell' && m.concentrateTons >= 1) {
      const revenue = Math.round(m.concentrateTons * (650 + m.oreGradeCuPct * 240 + m.oreGradeAuPpm * 190));
      setSaveState({
        ...cur,
        fundsUsd: cur.fundsUsd + revenue,
        mine: { ...m, concentrateTons: 0, totalSoldUsd: m.totalSoldUsd + revenue },
      });
      showToast(`فروش کنسانتره انجام شد: +$${revenue.toLocaleString()}`, 'success');
    }
  };

  // --- Character, Shop & Museum Handlers ---
  const handleUpdateCharacter = (nextChar: CharacterCustomization) => {
    setSaveState((prev) => ({ ...prev, character: nextChar }));
    engineRef.current?.setPlayerCharacterVisual(nextChar);
  };

  const handleUnlockOutfit = (
    outfitId: string,
    costCredits: number,
    costGems: number,
    label: string
  ) => {
    const cur = saveStateRef.current;
    if (cur.fundsUsd < costCredits || cur.rareGems < costGems) {
      showToast('اعتبار یا گوهر نادر کافی نیست', 'warn');
      return;
    }
    const nextChar: CharacterCustomization = {
      ...cur.character,
      outfitStyle: outfitId === 'outfit_specialized' ? 'specialized' : cur.character.outfitStyle,
      showHelmet: outfitId === 'outfit_specialized' ? true : cur.character.showHelmet,
    };
    setSaveState({
      ...cur,
      fundsUsd: cur.fundsUsd - costCredits,
      rareGems: cur.rareGems - costGems,
      character: nextChar,
      progression: {
        ...cur.progression,
        unlockedOutfitIds: [...cur.progression.unlockedOutfitIds, outfitId],
      },
    });
    engineRef.current?.setPlayerCharacterVisual(nextChar);
    showToast(`${label} بازگشایی و پوشیده شد!`, 'success');
  };

  const handleUpgradeEquipment = (
    slot: 'hammerTier' | 'scannerTier' | 'armorTier' | 'pulseBlasterTier',
    meta: UpgradeTierMeta
  ) => {
    const cur = saveStateRef.current;
    if (cur.fundsUsd < meta.costCredits || cur.rareGems < meta.costGems) {
      showToast('اعتبار یا گوهر کافی نیست', 'warn');
      return;
    }
    for (const [k, v] of Object.entries(meta.costResources)) {
      if ((cur.mineralResources[k as keyof MineralResources] ?? 0) < (v ?? 0)) {
        showToast('منابع معدنی کافی نیست — کانی‌ها را در موزه تصفیه کنید', 'warn');
        return;
      }
    }
    const nextRes: MineralResources = { ...cur.mineralResources };
    for (const [k, v] of Object.entries(meta.costResources)) {
      const rk = k as keyof MineralResources;
      nextRes[rk] = Math.max(0, nextRes[rk] - (v ?? 0));
    }
    if (slot === 'scannerTier') {
      engineRef.current?.setScannerTier(meta.tier);
    }
    setSaveState({
      ...cur,
      fundsUsd: cur.fundsUsd - meta.costCredits,
      rareGems: cur.rareGems - meta.costGems,
      mineralResources: nextRes,
      equipmentLoadout: {
        ...cur.equipmentLoadout,
        [slot]: meta.tier,
      },
    });
    showToast(`${meta.name} خریداری و فعال شد!`, 'success');
  };

  const handleSelectWeaponSkin = (skin: WeaponSkinId) => {
    setSaveState((prev) => ({
      ...prev,
      equipmentLoadout: { ...prev.equipmentLoadout, activeWeaponSkin: skin },
    }));
    showToast('ظاهر تجهیزات دفاعی تغییر یافت', 'info');
  };

  const handleSelectWeapon = (weaponId: WeaponId) => {
    const cur = saveStateRef.current;
    if (!cur.weapons[weaponId]?.unlocked) {
      showToast('ابتدا این سلاح را از فروشگاه تجهیزات تهیه کنید', 'warn');
      return;
    }
    engineRef.current?.setActiveWeapon(weaponId);
    setSaveState((prev) => ({ ...prev, activeWeapon: weaponId, combatMode: true }));
    showToast(`${getWeaponDef(weaponId).name} تجهیز شد`, 'success');
  };

  const handleBuyWeapon = (weaponId: WeaponId) => {
    const cur = saveStateRef.current;
    const def = getWeaponDef(weaponId);
    if (cur.weapons[weaponId]?.unlocked) return;
    if (cur.fundsUsd < def.unlockCostCredits) {
      showToast('اعتبار کافی نیست', 'warn');
      return;
    }
    const nextWeapons = {
      ...cur.weapons,
      [weaponId]: {
        unlocked: true,
        magAmmo: def.magSize,
        reserveAmmo: def.ammoPackCount * 2,
      },
    };
    engineRef.current?.syncWeapons(nextWeapons, weaponId, true);
    setSaveState({
      ...cur,
      fundsUsd: cur.fundsUsd - def.unlockCostCredits,
      activeWeapon: weaponId,
      combatMode: true,
      weapons: nextWeapons,
    });
    showToast(`${def.name} با خشاب کامل خریداری و آماده شلیک شد!`, 'success');
  };

  const handleBuyAmmo = (weaponId: WeaponId) => {
    const cur = saveStateRef.current;
    const def = getWeaponDef(weaponId);
    if (!cur.weapons[weaponId]?.unlocked) {
      showToast('ابتدا خود سلاح را تهیه کنید', 'warn');
      return;
    }
    if (cur.fundsUsd < def.ammoPackPrice) {
      showToast('اعتبار کافی نیست', 'warn');
      return;
    }
    const nextWeapons = {
      ...cur.weapons,
      [weaponId]: {
        ...cur.weapons[weaponId],
        reserveAmmo: cur.weapons[weaponId].reserveAmmo + def.ammoPackCount,
      },
    };
    engineRef.current?.syncWeapons(nextWeapons, cur.activeWeapon, cur.combatMode);
    setSaveState({
      ...cur,
      fundsUsd: cur.fundsUsd - def.ammoPackPrice,
      weapons: nextWeapons,
    });
    showToast(`+${def.ammoPackCount} تیر برای ${def.shortName} اضافه شد`, 'success');
  };

  const handleBuySupply = (supplyId: string, priceCredits: number) => {
    const cur = saveStateRef.current;
    if (cur.fundsUsd < priceCredits) {
      showToast('اعتبار کافی نیست', 'warn');
      return;
    }
    setSaveState({
      ...cur,
      fundsUsd: cur.fundsUsd - priceCredits,
      supplies: cur.supplies.map((s) => (s.id === supplyId ? { ...s, quantity: s.quantity + 1 } : s)),
    });
    showToast('آیتم تدارکات به کوله‌پشتی اضافه شد', 'success');
  };

  const handleToggleShowcase = (mineralId: string) => {
    const cur = saveStateRef.current;
    const exists = cur.progression.museumShowcaseIds.includes(mineralId);
    const nextShowcase = exists
      ? cur.progression.museumShowcaseIds.filter((id) => id !== mineralId)
      : [...cur.progression.museumShowcaseIds, mineralId];
    setSaveState({
      ...cur,
      progression: { ...cur.progression, museumShowcaseIds: nextShowcase },
    });
    showToast(exists ? 'نمونه از ویترین موزه برداشته شد' : 'نمونه در ویترین موزه قرار گرفت!', 'info');
  };

  const handleExtractResources = (mineralId: string) => {
    const cur = saveStateRef.current;
    if (cur.progression.refinedMineralIds.includes(mineralId)) return;
    const min = MINERALS.find((m) => m.id === mineralId);
    if (!min) return;
    const updated = applyRewardToSave(
      {
        ...cur,
        progression: {
          ...cur.progression,
          refinedMineralIds: [...cur.progression.refinedMineralIds, mineralId],
        },
      },
      {
        title: `تصفیه و استخراج منابع از ${min.name}`,
        subtitle: 'منابع خام استخراج‌شده برای ارتقاء تجهیزات در فروشگاه آماده هستند.',
        xp: 35,
        resources: { [min.resourceKey]: min.resourceAmount },
      }
    );
    setSaveState(updated);
    showToast(`+${min.resourceAmount} واحد منبع از ${min.name} استخراج شد`, 'success');
  };

  const handleSellMineralBonus = (mineralId: string) => {
    const cur = saveStateRef.current;
    const sample = cur.samples.find((s) => s.mineralId === mineralId && !s.sold);
    if (!sample) return;
    const price = sample.estimatedValueUsd ?? 200;
    setSaveState({
      ...cur,
      fundsUsd: cur.fundsUsd + price,
      samples: cur.samples.map((s) => (s.id === sample.id ? { ...s, sold: true } : s)),
    });
    showToast(`نمونه کانی به ارزش ${price} اعتبار فروخته شد`, 'success');
  };

  const activeMission = saveState.missions.find((m) => !m.completed) ?? null;

  return (
    <div dir="rtl" className="relative w-full h-full overflow-hidden bg-[#0f1316]">
      <div ref={mountRef} className="fixed inset-0 z-0" />

      {phase === 'menu' && panel === 'none' && (
        <MainMenu
          hasSave={Boolean(saveDates.manual || saveDates.auto)}
          characterName={saveState.character.displayName}
          level={saveState.progression.level}
          credits={saveState.fundsUsd}
          rareGems={saveState.rareGems}
          onChangeCharacterName={(name) =>
            handleUpdateCharacter({ ...saveState.character, displayName: name })
          }
          onNewExpedition={() => {
            const fresh = createFreshSave();
            startWithSave({
              ...fresh,
              character: saveStateRef.current.character,
              progression: {
                ...fresh.progression,
                unlockedOutfitIds: saveStateRef.current.progression.unlockedOutfitIds,
              },
            });
            showToast(`به مرزهای زمین خوش آمدید — خودرو، قایق، پهپاد و ${MINERALS.length} کانی آماده اکتشاف‌اند`, 'info');
          }}
          onContinue={() => {
            getLatestSaveAsync().then((latest) => {
              startWithSave(latest ? latest.save : createFreshSave());
            });
          }}
          onOpenPanel={(p) => {
            setPanel(p);
          }}
        />
      )}

      {phase === 'playing' && panel === 'none' && !pendingSpecimen && !activeReward && (
        <HUD
          player={player}
          survival={saveState.survival}
          activeTool={saveState.activeTool}
          day={saveState.day}
          timeHours={saveState.timeHours}
          fundsUsd={saveState.fundsUsd}
          level={saveState.progression.level}
          rareGems={saveState.rareGems}
          pulseBlasterTier={saveState.equipmentLoadout.pulseBlasterTier}
          playerName={saveState.character.displayName}
          prompt={prompt}
          activeMission={activeMission}
          scanProgress={scanProgress}
          hitMarker={hitMarker}
          toast={toast}
          onOpenPanel={(p) => {
            setPanel(p);
            engineRef.current?.setMode('paused');
          }}
          onPause={() => {
            setPhase('paused');
            engineRef.current?.setMode('paused');
          }}
          onInteract={() => engineRef.current?.triggerPrimaryInteract()}
          onTriggerDefensePulse={handleFireDefensePulse}
          onRecordWaypoint={handleRecordWaypoint}
          onExitVehicle={() => engineRef.current?.exitVehicle()}
          onToggleVehicleEngine={() => engineRef.current?.toggleVehicleEngine()}
          onHornVehicle={() => engineRef.current?.playVehicleHorn()}
          onVehicleSpecialAction={() => {
            if (player.controlMode === 'boat') collectSoilOrSediment('رسوب آبراهه‌ای');
            else if (
              player.controlMode === 'drone' ||
              player.controlMode === 'airplane' ||
              player.controlMode === 'helicopter'
            ) {
              runGeophysicsSurvey('پایش هوایی پهپاد');
            } else {
              engineRef.current?.playVehicleHorn();
            }
          }}
          onToggleCombatMode={() => engineRef.current?.toggleCombatMode()}
          onFireWeapon={() => engineRef.current?.fireActiveWeapon()}
          onReloadWeapon={() => engineRef.current?.reloadActiveWeapon()}
          onCycleWeapon={() => engineRef.current?.cycleWeapon()}
          onMobileAiming={(a) => engineRef.current?.setMobileAiming(a)}
          onMobileFiring={(a) => engineRef.current?.setMobileFiring(a)}
          onMobileMove={(x, y) => engineRef.current?.setMobileInput(x, y)}
          onMobileLook={(dx, dy) => engineRef.current?.addMobileLook(dx, dy)}
          onMobileJump={() => engineRef.current?.mobileJump()}
          onMobileSprint={(a) => engineRef.current?.setMobileSprint(a)}
          onMobileCrouch={() => engineRef.current?.toggleMobileCrouch()}
          onMobileDroneLift={(dir) => engineRef.current?.setMobileDroneLift(dir)}
          onMobileFlightLift={(dir) => engineRef.current?.setMobileFlightLift(dir)}
        />
      )}

      {panel === 'backpack' && (
        <EquipmentBackpack
          activeTool={saveState.activeTool}
          activeWeapon={saveState.activeWeapon}
          combatMode={saveState.combatMode}
          weapons={saveState.weapons}
          supplies={saveState.supplies}
          onSelectTool={(t) => {
            engineRef.current?.setTool(t);
            setSaveState((s) => ({ ...s, activeTool: t, combatMode: false }));
            setPanel('none');
            if (phase === 'playing') engineRef.current?.setMode('playing');
          }}
          onSelectWeapon={(w) => {
            handleSelectWeapon(w);
            setPanel('none');
            if (phase === 'playing') engineRef.current?.setMode('playing');
          }}
          onUseSupply={handleUseSupply}
          onDeployDrone={() => {
            if (!saveStateRef.current.fleet.drone.unlocked) {
              setPanel('vehicles');
              showToast('ابتدا پهپاد نقشه‌برداری را از مدیریت ناوگان فعال کنید', 'warn');
              return;
            }
            setPanel('none');
            setPhase('playing');
            engineRef.current?.setMode('playing');
            engineRef.current?.enterControlMode('drone');
          }}
          onClose={() => {
            setPanel('none');
            if (phase === 'playing') engineRef.current?.setMode('playing');
          }}
        />
      )}

      {panel === 'character' && (
        <CharacterSelectModal
          character={saveState.character}
          unlockedOutfitIds={saveState.progression.unlockedOutfitIds}
          credits={saveState.fundsUsd}
          rareGems={saveState.rareGems}
          level={saveState.progression.level}
          onUpdateCharacter={handleUpdateCharacter}
          onUnlockOutfit={handleUnlockOutfit}
          onStartWithCharacter={
            phase === 'menu'
              ? () => {
                  const fresh = createFreshSave();
                  startWithSave({
                    ...fresh,
                    character: saveStateRef.current.character,
                    progression: {
                      ...fresh.progression,
                      unlockedOutfitIds: saveStateRef.current.progression.unlockedOutfitIds,
                    },
                  });
                }
              : undefined
          }
          onClose={() => {
            setPanel('none');
            if (phase === 'playing') engineRef.current?.setMode('playing');
          }}
        />
      )}

      {pendingSpecimen && (
        <GeoFlashcardModal
          pending={pendingSpecimen}
          onConfirm={handleConfirmSpecimenLabel}
          onCancel={() => {
            setPendingSpecimen(null);
            if (phase === 'playing' && panel === 'none') engineRef.current?.setMode('playing');
          }}
        />
      )}

      <RewardModal
        reward={activeReward}
        level={saveState.progression.level}
        onClose={() => setActiveReward(null)}
      />

      <Panels
        panel={panel === 'backpack' || panel === 'character' ? 'none' : panel}
        paused={phase === 'paused'}
        onClose={() => {
          setPanel('none');
          if (phase === 'playing') engineRef.current?.setMode('playing');
        }}
        onResume={() => {
          setPanel('none');
          setPhase('playing');
          engineRef.current?.setMode('playing');
        }}
        onOpenPanel={(p) => {
          setPanel(p);
          engineRef.current?.setMode('paused');
        }}
        onReturnToMenu={() => {
          setPanel('none');
          setPhase('menu');
          engineRef.current?.setMode('menu');
        }}
        onResetCamera={() => {
          engineRef.current?.resetCameraOrientation();
          showToast('افق دوربین تراز شد', 'info');
        }}
        player={player}
        day={saveState.day}
        timeHours={saveState.timeHours}
        fundsUsd={saveState.fundsUsd}
        rareGems={saveState.rareGems}
        mineralResources={saveState.mineralResources}
        loadout={saveState.equipmentLoadout}
        progression={saveState.progression}
        supplies={saveState.supplies}
        onUseSupply={handleUseSupply}
        samples={saveState.samples}
        measurements={saveState.measurements}
        xrfReadings={saveState.xrfReadings}
        geophysicsReadings={saveState.geophysicsReadings}
        fieldPhotos={saveState.fieldPhotos}
        discoveredMineralIds={saveState.discoveredMineralIds}
        discoveredLocationIds={saveState.discoveredLocationIds}
        waypoints={saveState.waypoints}
        initialLabStation={initialLabStation}
        drillHoles={saveState.drillHoles}
        mine={saveState.mine}
        fleet={saveState.fleet}
        notebook={saveState.notebook}
        inspectedOutcropIds={saveState.inspectedOutcropIds}
        missions={saveState.missions}
        settings={saveState.settings}
        onUpdateSettings={(next: GameSettings) => {
          setSaveState((s) => ({ ...s, settings: next }));
          engineRef.current?.setSettings(next);
        }}
        onRegisterSample={handleRegisterSample}
        onPrepSample={handlePrepSample}
        onAnalyzeSample={handleAnalyzeSample}
        onMagneticTest={handleMagneticTest}
        onInspectMicroscope={handleInspectMicroscope}
        onSellSample={handleSellSample}
        onUpdateSampleNote={(sampleId, note) =>
          setSaveState((s) => ({
            ...s,
            samples: s.samples.map((sp) => (sp.id === sampleId ? { ...sp, playerNote: note } : sp)),
          }))
        }
        onAddNotebookNote={(title, content) =>
          setSaveState((s) => ({
            ...s,
            notebook: [
              { id: `nb_u_${Date.now()}`, day: s.day, time: formatHHMM(s.timeHours), title, category: 'مشاهده', content },
              ...s.notebook,
            ],
          }))
        }
        onFastTravel={(x, z, label) => {
          engineRef.current?.teleportTo(x, z, 0);
          showToast(`انتقال به ${label}`, 'info');
        }}
        onAddWaypointHere={handleRecordWaypoint}
        onDeleteWaypoint={handleDeleteWaypoint}
        onEnterVehicle={(k) => {
          if (phase === 'menu') {
            startWithSave(saveStateRef.current);
          } else {
            setPanel('none');
            setPhase('playing');
            engineRef.current?.setMode('playing');
          }
          engineRef.current?.enterControlMode(k);
        }}
        onUnlockVehicle={handleUnlockVehicle}
        onServiceVehicle={handleServiceVehicle}
        onRecallTruck={() => engineRef.current?.recallTruckNearPlayer()}
        onRunGeophysics={runGeophysicsSurvey}
        onDrillBorehole={handleDrillBorehole}
        onActivateMine={handleActivateMine}
        onBuyMineEquip={handleBuyMineEquip}
        onMineAction={handleMineAction}
        onUpgradeEquipment={handleUpgradeEquipment}
        onSelectWeaponSkin={handleSelectWeaponSkin}
        weapons={saveState.weapons}
        onBuyWeapon={handleBuyWeapon}
        onBuyAmmo={handleBuyAmmo}
        onBuySupply={handleBuySupply}
        onToggleShowcase={handleToggleShowcase}
        onExtractResources={handleExtractResources}
        onSellMineralBonus={handleSellMineralBonus}
        onSaveManual={() => {
          const p = playerRef.current;
          const snap: ExpeditionSave = { ...saveStateRef.current, player: { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch } };
          saveExpeditionAsync(snap, 'manual').then((saved) => {
            if (saved) {
              setSaveDates((d) => ({ ...d, manual: saved.savedAt }));
              showToast('وضعیت عملیات در حافظه دائمی مرورگر (IndexedDB) ذخیره شد', 'success');
            }
          });
        }}
        onLoadSlot={(slot) => {
          loadExpeditionAsync(slot).then((loaded) => {
            if (!loaded) return;
            startWithSave(loaded);
            showToast(slot === 'manual' ? 'ذخیره دستی بارگذاری شد' : 'ذخیره خودکار بارگذاری شد', 'success');
          });
        }}
        onResetSaves={() => {
          clearSavesAsync().then(() => {
            setSaveDates({ manual: null, auto: null });
            showToast('ذخیره‌های محلی پاک شدند', 'info');
          });
        }}
        manualSaveDate={saveDates.manual}
        autoSaveDate={saveDates.auto}
      />
    </div>
  );
}
