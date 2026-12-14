import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Eye,
  Flame,
  Layers,
  Pause,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  Waves,
  X,
} from 'lucide-react';
import { IRAN_CITIES_DATABASE } from '../data/iranCities';
import { IRAN_MAJOR_FAULTS } from '../data/iranFaults';
import { IRAN_BORDER_COORDS, IRAN_REFERENCE_CITIES } from '../data/iranGeo';
import { computeFaultCentroid, simulateFaultRuptureScenario } from '../services/faultHazardEngine';
import type {
  EarthquakeEvent,
  FaultMechanism,
  FaultRuptureScenarioResult,
  FaultRuptureScenarioSpec,
  IranMajorFault,
  SeismicStation,
  StationWaveStatus,
} from '../types/seismic';
import { formatPersianDateTime, getMagnitudeStyle } from '../utils/formatters';
import { probeOpenStationsWaveBatch, probeStationWaveStatus } from '../services/waveStatusService';
import { ReportExportButtons } from './ReportExportButtons';
import type { StructuredReportSpec } from '../services/reportExportEngine';

// Pre-allocated math helpers outside render loop (zero GC churn)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _color = new THREE.Color();
const _dummy = new THREE.Object3D();

const LON_MIN = 43.5;
const LON_MAX = 64.0;
const LAT_MIN = 24.0;
const LAT_MAX = 40.2;
const WORLD_W = 28.0; // X span (-14 .. +14)
const WORLD_D = 22.0; // Z span (-11 .. +11)

function lonToX(lon: number): number {
  return ((lon - LON_MIN) / (LON_MAX - LON_MIN) - 0.5) * WORLD_W;
}

function latToZ(lat: number): number {
  return (0.5 - (lat - LAT_MIN) / (LAT_MAX - LAT_MIN)) * WORLD_D;
}

/**
 * Simplified physiographic relief model for the Iranian Plateau (Zagros, Alborz,
 * Kopet Dagh, Makran, Caspian depression, and Persian Gulf/Oman Sea basins)
 * so 3D stations sit naturally on mountain belts and basins.
 */
function iranReliefHeight(lon: number, lat: number): number {
  // Zagros NW-SE fold-thrust belt ridge
  const zagrosLineLat = 37.0 - (lon - 44.5) * 0.72;
  const distZagros = Math.abs(lat - zagrosLineLat);
  const zagros =
    lon >= 44.0 && lon <= 57.5 && lat >= 26.5 && lat <= 37.8
      ? Math.exp(-(distZagros * distZagros) / 2.6) * 0.95
      : 0;

  // Alborz E-W arc south of Caspian Sea
  const alborzDist = Math.abs(lat - (36.15 - Math.pow((lon - 51.5) * 0.14, 2)));
  const alborz =
    lon >= 48.0 && lon <= 56.5 ? Math.exp(-(alborzDist * alborzDist) / 0.85) * 1.1 : 0;

  // Kopet Dagh & Khorasan NE highlands
  const kopet =
    lon >= 56.0 && lon <= 61.5 && lat >= 34.5 && lat <= 38.2
      ? Math.exp(-Math.pow(lat - 36.8, 2) / 1.4) * 0.65
      : 0;

  // Makran & Taftan / Bazman volcanic arc
  const makran =
    lon >= 57.5 && lon <= 63.0 && lat >= 25.5 && lat <= 29.8
      ? Math.exp(-Math.pow(lat - 27.6, 2) / 1.8) * 0.52
      : 0;

  // Iranian plateau baseline inside approximate continental bounds
  const insidePlateau =
    lon >= 44.2 && lon <= 62.5 && lat >= 25.8 && lat <= 39.2 ? 0.32 : 0.0;

  // Caspian & Persian Gulf depressions
  const caspian =
    lon >= 48.5 && lon <= 54.0 && lat >= 37.3 && lat <= 40.2
      ? -Math.exp(-Math.pow(lat - 38.8, 2) / 1.5) * 0.28
      : 0;
  const persianGulf =
    lat < 29.2 && lon < 56.5 && lat < 30.2 - (lon - 48.0) * 0.45 ? -0.25 : 0;
  const omanSea = lat < 25.4 && lon >= 56.5 ? -0.25 : 0;

  const microRipple = Math.sin(lon * 2.1) * Math.cos(lat * 2.3) * 0.06;
  return Math.max(-0.32, insidePlateau + zagros + alborz + kopet + makran + caspian + persianGulf + omanSea + microRipple);
}

let cachedTerrainCanvas: HTMLCanvasElement | null = null;
const cachedCityLabelCanvases = new Map<string, HTMLCanvasElement>();

function getTerrainCanvas(): HTMLCanvasElement {
  if (cachedTerrainCanvas) return cachedTerrainCanvas;
  const w = 512;
  const h = 400;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let py = 0; py < h; py++) {
    const lat = LAT_MAX - (py / (h - 1)) * (LAT_MAX - LAT_MIN);
    for (let px = 0; px < w; px++) {
      const lon = LON_MIN + (px / (w - 1)) * (LON_MAX - LON_MIN);
      const elev = iranReliefHeight(lon, lat);

      let r = 10;
      let g = 22;
      let b = 40;

      if (elev < 0) {
        // Luminous ocean-blue seas (Caspian Sea, Persian Gulf, Oman Sea)
        r = 166;
        g = 211;
        b = 247;
      } else {
        // Bright alabaster plateau transitioning into sky-and-royal blue mountain ridges
        const t = Math.min(1, Math.max(0, elev / 1.45));
        r = Math.round(244 - t * 145);
        g = Math.round(248 - t * 88);
        b = Math.round(255 - t * 18);
      }

      const idx = (py * w + px) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle scientific lat/lon graticule in ocean blue
  ctx.strokeStyle = 'rgba(29, 78, 216, 0.14)';
  ctx.lineWidth = 1;
  for (let lon = 44; lon <= 64; lon += 2) {
    const x = ((lon - LON_MIN) / (LON_MAX - LON_MIN)) * w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let lat = 24; lat <= 40; lat += 2) {
    const y = ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * h;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  cachedTerrainCanvas = canvas;
  return canvas;
}

function createTerrainTexture(): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(getTerrainCanvas());
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createCityLabelTexture(label: string): THREE.CanvasTexture {
  let canvas = cachedCityLabelCanvases.get(label);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 64);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.strokeStyle = 'rgba(29, 78, 216, 0.38)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(18, 12, 220, 40, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0B1B36';
    ctx.font = 'bold 22px Vazirmatn, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 128, 33);
    cachedCityLabelCanvases.set(label, canvas);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

type CameraPresetId = 'iran' | 'alborz' | 'zagros' | 'makran' | 'subsurface';

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { labelFa: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  iran: { labelFa: 'ایران کامل', pos: [0, 16.5, 16.5], target: [0, 0.2, 0] },
  alborz: { labelFa: 'البرز و تهران', pos: [-2.2, 7.2, 3.8], target: [-2.8, 0.7, -4.1] },
  zagros: { labelFa: 'زاگرس', pos: [-9.8, 8.2, 7.2], target: [-5.5, 0.6, 0.4] },
  makran: { labelFa: 'مکران و جنوب', pos: [5.8, 8.2, 13.5], target: [4.2, 0.4, 5.2] },
  subsurface: { labelFa: 'نمای عمق کانونی', pos: [14.5, 3.2, 15.5], target: [0, -1.6, 0] },
};

function getWaveColorHex(
  station: SeismicStation,
  wave: StationWaveStatus | undefined
): number {
  if (wave?.level === 'triggered') return 0xdc2626; // Crimson
  if (wave?.level === 'elevated') return 0xd97706; // Amber
  if (wave?.level === 'quiet') return 0x0d9488; // Soft Turquoise confirmed quiet
  if (station.dataAvailability === 'waveform_permitted') return 0x0284c7; // Ocean Blue open broadband
  if (station.isOperational) return 0x1d4ed8; // Royal Blue operational metadata
  return 0x64748b; // Slate historical / inactive
}

function getFaultColorHex(mechanism: FaultMechanism): number {
  if (mechanism === 'reverse') return 0xdc2626; // Crimson thrust/reverse
  if (mechanism === 'strike_slip') return 0xd97706; // Amber strike-slip
  if (mechanism === 'oblique') return 0x7c3aed; // Violet oblique
  return 0x0f766e; // Deep teal subduction
}

interface SeismicMap3DProps {
  stations: SeismicStation[];
  events: EarthquakeEvent[];
  waveStatuses: Record<string, StationWaveStatus>;
  onUpdateWaveStatuses: (patch: Record<string, StationWaveStatus>) => void;
  selectedStation?: SeismicStation | null;
  selectedEvent?: EarthquakeEvent | null;
  initialFaultScenario?: FaultRuptureScenarioSpec | null;
  onSelectStation?: (st: SeismicStation | null) => void;
  onSelectEvent?: (ev: EarthquakeEvent | null) => void;
  onAnalyzeStationWaveform?: (st: SeismicStation) => void;
}

export const SeismicMap3D: React.FC<SeismicMap3DProps> = ({
  stations,
  events,
  waveStatuses,
  onUpdateWaveStatuses,
  selectedStation: externalSelectedStation,
  selectedEvent: externalSelectedEvent,
  initialFaultScenario,
  onSelectStation,
  onSelectEvent,
  onAnalyzeStationWaveform,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('iran');
  const [showStations, setShowStations] = useState(true);
  const [showEvents, setShowEvents] = useState(true);
  const [showFaults, setShowFaults] = useState(true);
  const [showWavefronts, setShowWavefronts] = useState(true);
  const [showCityLabels, setShowCityLabels] = useState(true);
  const [probingWaves, setProbingWaves] = useState(false);

  const [simPaused, setSimPaused] = useState(false);
  const [simSpeed, setSimSpeed] = useState<number>(1);
  const [simClockSec, setSimClockSec] = useState<number>(0);

  const [focusedStation, setFocusedStation] = useState<SeismicStation | null>(null);
  const [focusedEvent, setFocusedEvent] = useState<EarthquakeEvent | null>(null);
  const [focusedFault, setFocusedFault] = useState<IranMajorFault | null>(null);

  // Fault Rupture Scenario controls
  const [scenarioFaultId, setScenarioFaultId] = useState<string>(
    initialFaultScenario?.faultId || IRAN_MAJOR_FAULTS[0].id
  );
  const [scenarioMag, setScenarioMag] = useState<number>(initialFaultScenario?.magnitude ?? 6.8);
  const [scenarioDepthKm, setScenarioDepthKm] = useState<number>(
    initialFaultScenario?.focalDepthKm ?? 12
  );
  const [scenarioTargetCityId, setScenarioTargetCityId] = useState<string | undefined>(
    initialFaultScenario?.targetCityId
  );
  const [scenarioActive, setScenarioActive] = useState<boolean>(Boolean(initialFaultScenario));

  const activeScenarioResult: FaultRuptureScenarioResult | null = useMemo(() => {
    const fault = IRAN_MAJOR_FAULTS.find((f) => f.id === scenarioFaultId);
    if (!fault) return null;
    const targetCity = scenarioTargetCityId
      ? IRAN_CITIES_DATABASE.find((c) => c.id === scenarioTargetCityId) || null
      : null;
    return simulateFaultRuptureScenario({
      fault,
      scenarioMagnitude: scenarioMag,
      focalDepthKm: scenarioDepthKm,
      targetCity,
    });
  }, [scenarioFaultId, scenarioMag, scenarioDepthKm, scenarioTargetCityId]);

  // Refs synced to Three.js loop without recreating renderer
  const stationsRef = useRef(stations);
  const eventsRef = useRef(events);
  const waveStatusesRef = useRef(waveStatuses);
  const focusedEventIdRef = useRef<string | null>(null);
  const focusedFaultIdRef = useRef<string | null>(null);
  const activeScenarioRef = useRef<{
    active: boolean;
    result: FaultRuptureScenarioResult | null;
  }>({ active: false, result: null });
  const simPausedRef = useRef(simPaused);
  const simSpeedRef = useRef(simSpeed);
  const simTimeRef = useRef(0);
  const layersConfigRef = useRef({
    showStations,
    showEvents,
    showFaults,
    showWavefronts,
    showCityLabels,
  });
  const cameraTargetAnimRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(...CAMERA_PRESETS.iran.pos),
    target: new THREE.Vector3(...CAMERA_PRESETS.iran.target),
  });
  const rebuildDynamicSceneRef = useRef<(() => void) | null>(null);
  const onSelectStationRef = useRef(onSelectStation);
  const onSelectEventRef = useRef(onSelectEvent);

  stationsRef.current = stations;
  eventsRef.current = events;
  waveStatusesRef.current = waveStatuses;
  focusedEventIdRef.current = focusedEvent?.id || externalSelectedEvent?.id || null;
  focusedFaultIdRef.current = focusedFault?.id || (scenarioActive ? scenarioFaultId : null);
  activeScenarioRef.current = { active: scenarioActive, result: activeScenarioResult };
  simPausedRef.current = simPaused;
  simSpeedRef.current = simSpeed;
  layersConfigRef.current = {
    showStations,
    showEvents,
    showFaults,
    showWavefronts,
    showCityLabels,
  };
  onSelectStationRef.current = onSelectStation;
  onSelectEventRef.current = onSelectEvent;

  // Summarize real wave states across all discovered stations
  const waveSummary = useMemo(() => {
    let quiet = 0;
    let elevated = 0;
    let triggered = 0;
    let noData = 0;
    let operationalOpen = 0;
    for (const st of stations) {
      if (st.isOperational) operationalOpen += 1;
      const ws = waveStatuses[st.id];
      if (!ws) continue;
      if (ws.level === 'quiet') quiet += 1;
      else if (ws.level === 'elevated') elevated += 1;
      else if (ws.level === 'triggered') triggered += 1;
      else if (ws.level === 'no_data') noData += 1;
    }
    return { total: stations.length, operationalOpen, quiet, elevated, triggered, noData };
  }, [stations, waveStatuses]);

  const handleProbeWaves = async () => {
    if (probingWaves || stations.length === 0) return;
    setProbingWaves(true);
    try {
      await probeOpenStationsWaveBatch(
        stations,
        (status) => {
          onUpdateWaveStatuses({ [status.stationId]: status });
        },
        6
      );
    } finally {
      setProbingWaves(false);
    }
  };

  // Auto-probe open stations once when stations arrive and no wave statuses are recorded yet
  useEffect(() => {
    if (stations.length > 0 && Object.keys(waveStatuses).length === 0 && !probingWaves) {
      handleProbeWaves();
    }
  }, [stations.length]);

  const handleInspectSingleStation = async (st: SeismicStation) => {
    setFocusedEvent(null);
    setFocusedStation(st);
    onSelectEventRef.current?.(null);
    onSelectStationRef.current?.(st);

    if (!waveStatusesRef.current[st.id]) {
      onUpdateWaveStatuses({
        [st.id]: {
          stationId: st.id,
          level: 'probing',
          levelLabelFa: 'در حال دریافت داده موج از EarthScope...',
          maxStaLta: null,
          rmsAmplitude: null,
          peakAmplitude: null,
          dominantFrequencyHz: null,
          sampleRateHz: null,
          pWavePickTime: null,
          checkedAt: new Date().toISOString(),
        },
      });
      const status = await probeStationWaveStatus(st);
      onUpdateWaveStatuses({ [st.id]: status });
    }
  };

  // Sync external selectedStation / selectedEvent / initialFaultScenario to 3D camera & inspector
  useEffect(() => {
    if (externalSelectedEvent) {
      setFocusedStation(null);
      setFocusedFault(null);
      setFocusedEvent(externalSelectedEvent);
      const x = lonToX(externalSelectedEvent.longitude);
      const z = latToZ(externalSelectedEvent.latitude);
      const y = iranReliefHeight(externalSelectedEvent.longitude, externalSelectedEvent.latitude);
      cameraTargetAnimRef.current.target.set(x, y - 0.3, z);
      cameraTargetAnimRef.current.pos.set(x + 3.2, y + 5.6, z + 5.4);
      cameraTargetAnimRef.current.active = true;
    } else if (externalSelectedStation) {
      setFocusedEvent(null);
      setFocusedFault(null);
      setFocusedStation(externalSelectedStation);
      const x = lonToX(externalSelectedStation.longitude);
      const z = latToZ(externalSelectedStation.latitude);
      const y = iranReliefHeight(externalSelectedStation.longitude, externalSelectedStation.latitude);
      cameraTargetAnimRef.current.target.set(x, y + 0.25, z);
      cameraTargetAnimRef.current.pos.set(x + 2.8, y + 4.8, z + 4.8);
      cameraTargetAnimRef.current.active = true;
    }
  }, [externalSelectedEvent?.id, externalSelectedStation?.id]);

  useEffect(() => {
    if (!initialFaultScenario) return;
    const fault = IRAN_MAJOR_FAULTS.find((f) => f.id === initialFaultScenario.faultId);
    if (!fault) return;
    setShowFaults(true);
    setShowWavefronts(true);
    setFocusedStation(null);
    setFocusedEvent(null);
    setFocusedFault(fault);
    setScenarioFaultId(fault.id);
    setScenarioMag(initialFaultScenario.magnitude);
    setScenarioDepthKm(initialFaultScenario.focalDepthKm);
    setScenarioTargetCityId(initialFaultScenario.targetCityId);
    setScenarioActive(true);
    simTimeRef.current = 0;
    setSimClockSec(0);
    setSimPaused(false);

    const centroid = computeFaultCentroid(fault);
    const x = lonToX(centroid.lon);
    const z = latToZ(centroid.lat);
    const y = iranReliefHeight(centroid.lon, centroid.lat);
    cameraTargetAnimRef.current.target.set(x, y - 0.2, z);
    cameraTargetAnimRef.current.pos.set(x + 3.4, y + 6.4, z + 6.2);
    cameraTargetAnimRef.current.active = true;
  }, [
    initialFaultScenario?.faultId,
    initialFaultScenario?.magnitude,
    initialFaultScenario?.focalDepthKm,
    initialFaultScenario?.targetCityId,
  ]);

  // Trigger Three.js scene rebuild when stations, events, faults, scenarios, or visibility change
  useEffect(() => {
    rebuildDynamicSceneRef.current?.();
  }, [
    stations,
    events,
    waveStatuses,
    showStations,
    showEvents,
    showFaults,
    showWavefronts,
    showCityLabels,
    focusedEvent?.id,
    externalSelectedEvent?.id,
    focusedFault?.id,
    scenarioActive,
    scenarioFaultId,
    scenarioMag,
    scenarioDepthKm,
    scenarioTargetCityId,
  ]);

  const handleSelectFaultFromUi = (fault: IranMajorFault, launchScenario = false) => {
    setShowFaults(true);
    setFocusedStation(null);
    setFocusedEvent(null);
    setFocusedFault(fault);
    setScenarioFaultId(fault.id);
    setScenarioMag(Number(Math.min(fault.maxExpectedMag, Math.max(5.8, fault.maxExpectedMag - 0.4)).toFixed(1)));
    if (launchScenario) {
      setShowWavefronts(true);
      setScenarioActive(true);
      simTimeRef.current = 0;
      setSimClockSec(0);
      setSimPaused(false);
    }
    const centroid = computeFaultCentroid(fault);
    const x = lonToX(centroid.lon);
    const z = latToZ(centroid.lat);
    const y = iranReliefHeight(centroid.lon, centroid.lat);
    cameraTargetAnimRef.current.target.set(x, y - 0.2, z);
    cameraTargetAnimRef.current.pos.set(x + 3.4, y + 6.4, z + 6.2);
    cameraTargetAnimRef.current.active = true;
  };

  const handleReplaySimulation = () => {
    simTimeRef.current = 0;
    setSimClockSec(0);
    setSimPaused(false);
  };

  // Smooth camera preset selection
  const selectCameraPreset = (id: CameraPresetId) => {
    setCameraPreset(id);
    const p = CAMERA_PRESETS[id];
    cameraTargetAnimRef.current.pos.set(...p.pos);
    cameraTargetAnimRef.current.target.set(...p.target);
    cameraTargetAnimRef.current.active = true;
  };

  // Initialize Three.js WebGL scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl = probeCanvas.getContext('webgl2');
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

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 540;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xedf4ff);
    scene.fog = new THREE.FogExp2(0xedf4ff, 0.011);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 180);
    camera.position.set(...CAMERA_PRESETS.iran.pos);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // Studio environment map for metallic masts & domes on hardware WebGL
    let envTarget: THREE.WebGLRenderTarget | null = null;
    if (!isSoftwareGl) {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
      scene.environment = envTarget.texture;
      roomEnv.dispose();
      pmremGenerator.dispose();
    }

    // 3-point daylight studio lighting rig
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x93c5fd, 1.05);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.65);
    keyLight.position.set(14, 24, 14);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -18;
      keyLight.shadow.camera.right = 18;
      keyLight.shadow.camera.top = 18;
      keyLight.shadow.camera.bottom = -18;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.65);
    rimLight.position.set(-16, 10, -14);
    scene.add(rimLight);

    // OrbitControls (damping disabled on software WebGL)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.iran.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minDistance = 5;
    controls.maxDistance = 36;
    controls.addEventListener('start', () => {
      cameraTargetAnimRef.current.active = false;
    });

    // Track disposable resources
    const staticDisposables: Array<{ dispose: () => void }> = [];

    // 1. 3D Iranian Topographic Terrain Mesh
    const segW = 96;
    const segD = 76;
    const terrainGeo = new THREE.PlaneGeometry(WORLD_W, WORLD_D, segW, segD);
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const lon = (x / WORLD_W + 0.5) * (LON_MAX - LON_MIN) + LON_MIN;
      const lat = (0.5 - z / WORLD_D) * (LAT_MAX - LAT_MIN) + LAT_MIN;
      posAttr.setY(i, iranReliefHeight(lon, lat));
    }
    terrainGeo.computeVertexNormals();
    const terrainTexture = createTerrainTexture();
    terrainTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const terrainMat = new THREE.MeshStandardMaterial({
      map: terrainTexture,
      roughness: 0.82,
      metalness: 0.05,
      transparent: true,
      opacity: 0.94,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = !isSoftwareGl;
    scene.add(terrainMesh);
    staticDisposables.push(terrainGeo, terrainTexture, terrainMat);

    // 2. Subsurface Lithosphere Reference Grid (-2.8 depth plane)
    const subGrid = new THREE.GridHelper(WORLD_W, 14, 0x3b82f6, 0xbfdbfe);
    subGrid.position.y = -2.8;
    (subGrid.material as THREE.Material).transparent = true;
    (subGrid.material as THREE.Material).opacity = 0.5;
    scene.add(subGrid);
    staticDisposables.push(subGrid.geometry, subGrid.material as THREE.Material);

    // 3. Iran National Border 3D Tube (Royal Blue)
    const borderPts = IRAN_BORDER_COORDS.map(([lon, lat]) => {
      const y = iranReliefHeight(lon, lat) + 0.08;
      return new THREE.Vector3(lonToX(lon), y, latToZ(lat));
    });
    const borderCurve = new THREE.CatmullRomCurve3(borderPts, true);
    const borderTubeGeo = new THREE.TubeGeometry(borderCurve, 220, 0.05, 6, true);
    const borderTubeMat = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      roughness: 0.35,
      metalness: 0.3,
    });
    const borderMesh = new THREE.Mesh(borderTubeGeo, borderTubeMat);
    scene.add(borderMesh);
    staticDisposables.push(borderTubeGeo, borderTubeMat);

    // 4. Reference Cities Group (beacons + sprite labels)
    const citiesGroup = new THREE.Group();
    const cityPinGeo = new THREE.CylinderGeometry(0.05, 0.08, 0.16, 8);
    const cityPinMat = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.25,
      roughness: 0.4,
    });
    staticDisposables.push(cityPinGeo, cityPinMat);

    for (const city of IRAN_REFERENCE_CITIES) {
      const x = lonToX(city.lon);
      const z = latToZ(city.lat);
      const y = iranReliefHeight(city.lon, city.lat);
      const pin = new THREE.Mesh(cityPinGeo, cityPinMat);
      pin.position.set(x, y + 0.08, z);
      citiesGroup.add(pin);

      const labelTex = createCityLabelTexture(city.nameFa);
      const spriteMat = new THREE.SpriteMaterial({
        map: labelTex,
        transparent: true,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.position.set(x, y + 0.55, z);
      sprite.scale.set(1.55, 0.39, 1);
      citiesGroup.add(sprite);
      staticDisposables.push(labelTex, spriteMat);
    }
    scene.add(citiesGroup);

    // Dynamic groups for stations, earthquakes, and animated wavefronts
    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);

    // Shared geometries/materials for multi-part instanced stations
    const baseGeo = new THREE.CylinderGeometry(0.11, 0.15, 0.08, 8);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a8a,
      roughness: 0.68,
      metalness: 0.25,
    });
    const mastGeo = new THREE.CylinderGeometry(0.032, 0.042, 0.42, 8);
    const mastMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.25,
      metalness: 0.85,
    });
    const domeGeo = new THREE.OctahedronGeometry(0.11, 1);
    const domeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.25,
      metalness: 0.25,
      emissive: 0x0284c7,
      emissiveIntensity: 0.2,
    });
    const waveRingGeo = new THREE.RingGeometry(0.17, 0.23, 24);
    waveRingGeo.rotateX(-Math.PI / 2);
    const waveRingMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const eqHypoGeo = new THREE.SphereGeometry(1, 20, 16);
    const eqRingGeo = new THREE.RingGeometry(0.24, 0.31, 32);
    eqRingGeo.rotateX(-Math.PI / 2);
    const wavefrontGeo = new THREE.RingGeometry(0.94, 1.0, 48);
    wavefrontGeo.rotateX(-Math.PI / 2);

    staticDisposables.push(
      baseGeo,
      baseMat,
      mastGeo,
      mastMat,
      domeGeo,
      domeMat,
      waveRingGeo,
      waveRingMat,
      eqHypoGeo,
      eqRingGeo,
      wavefrontGeo
    );

    // Dynamic objects refs for per-frame wave animation & raycasting
    let stationBaseInst: THREE.InstancedMesh | null = null;
    let stationDomeInst: THREE.InstancedMesh | null = null;
    let stationWaveRingInst: THREE.InstancedMesh | null = null;
    let activeStationIndices: Array<{ station: SeismicStation; x: number; y: number; z: number; wave?: StationWaveStatus }> = [];

    const eqPickTargets: THREE.Mesh[] = [];
    const faultPickTargets: THREE.Mesh[] = [];
    const eqWavefrontEmitters: Array<{
      pRing: THREE.Mesh;
      sRing: THREE.Mesh;
      phaseOffset: number;
      maxRadius: number;
    }> = [];
    const dynamicDisposables: Array<{ dispose: () => void }> = [];

    const clearDynamicGroup = () => {
      while (dynamicGroup.children.length > 0) {
        dynamicGroup.remove(dynamicGroup.children[0]);
      }
      for (const d of dynamicDisposables) d.dispose();
      dynamicDisposables.length = 0;
      stationBaseInst = null;
      stationDomeInst = null;
      stationWaveRingInst = null;
      activeStationIndices = [];
      eqPickTargets.length = 0;
      faultPickTargets.length = 0;
      eqWavefrontEmitters.length = 0;
    };

    const rebuildDynamicScene = () => {
      clearDynamicGroup();
      const cfg = layersConfigRef.current;
      citiesGroup.visible = cfg.showCityLabels;

      // Build Major Iranian Active Faults (Surface Trace Tubes + 3D Dipping Subsurface Planes)
      if (cfg.showFaults) {
        const scenarioInfo = activeScenarioRef.current;
        const selectedFaultId = focusedFaultIdRef.current;

        for (const fault of IRAN_MAJOR_FAULTS) {
          if (fault.coordinates.length < 2) continue;
          const isSelected = selectedFaultId === fault.id;
          const isRupturing = scenarioInfo.active && scenarioInfo.result?.fault.id === fault.id;
          const baseHex = getFaultColorHex(fault.mechanism);
          const displayHex = isRupturing ? 0xef4444 : baseHex;

          const surfacePts = fault.coordinates.map(([lon, lat]) => {
            const y = iranReliefHeight(lon, lat) + 0.065;
            return new THREE.Vector3(lonToX(lon), y, latToZ(lat));
          });
          const curve = new THREE.CatmullRomCurve3(surfacePts, false);
          const tubeGeo = new THREE.TubeGeometry(
            curve,
            Math.max(24, surfacePts.length * 12),
            isRupturing ? 0.088 : isSelected ? 0.072 : 0.044,
            6,
            false
          );
          const tubeMat = new THREE.MeshStandardMaterial({
            color: displayHex,
            emissive: displayHex,
            emissiveIntensity: isRupturing ? 0.95 : isSelected ? 0.65 : 0.25,
            roughness: 0.35,
            metalness: 0.2,
          });
          const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
          tubeMesh.userData = { fault };
          tubeMesh.layers.enable(1);
          dynamicGroup.add(tubeMesh);
          faultPickTargets.push(tubeMesh);
          dynamicDisposables.push(tubeGeo, tubeMat);

          // Subsurface 3D dipping fault plane ribbon
          const dipRad = (Math.max(15, Math.min(88, fault.dipDeg)) * Math.PI) / 180;
          const azRad = (fault.dipAzimuthDeg * Math.PI) / 180;
          const depthWorld = Math.min(2.4, Math.max(0.75, fault.seismogenicDepthKm * 0.06));
          const horizThrow = Math.min(1.6, depthWorld / Math.tan(dipRad));
          const dx = Math.sin(azRad) * horizThrow;
          const dz = -Math.cos(azRad) * horizThrow;

          const sampled = curve.getPoints(Math.max(12, surfacePts.length * 4));
          const planePositions = new Float32Array(sampled.length * 2 * 3);
          const indices: number[] = [];

          for (let i = 0; i < sampled.length; i++) {
            const top = sampled[i];
            const topIdx = i * 2;
            const botIdx = topIdx + 1;
            planePositions[topIdx * 3] = top.x;
            planePositions[topIdx * 3 + 1] = top.y;
            planePositions[topIdx * 3 + 2] = top.z;

            planePositions[botIdx * 3] = top.x + dx;
            planePositions[botIdx * 3 + 1] = top.y - depthWorld;
            planePositions[botIdx * 3 + 2] = top.z + dz;

            if (i < sampled.length - 1) {
              const a = topIdx;
              const b = botIdx;
              const c = (i + 1) * 2;
              const d = c + 1;
              indices.push(a, b, c, b, d, c);
            }
          }

          const planeGeo = new THREE.BufferGeometry();
          planeGeo.setAttribute('position', new THREE.BufferAttribute(planePositions, 3));
          planeGeo.setIndex(indices);
          planeGeo.computeVertexNormals();

          const planeMat = new THREE.MeshStandardMaterial({
            color: displayHex,
            emissive: displayHex,
            emissiveIntensity: isRupturing ? 0.5 : isSelected ? 0.3 : 0.1,
            transparent: true,
            opacity: isRupturing ? 0.45 : isSelected ? 0.34 : 0.16,
            roughness: 0.55,
            metalness: 0.1,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          const planeMesh = new THREE.Mesh(planeGeo, planeMat);
          planeMesh.userData = { fault };
          planeMesh.layers.enable(1);
          dynamicGroup.add(planeMesh);
          faultPickTargets.push(planeMesh);
          dynamicDisposables.push(planeGeo, planeMat);
        }
      }

      // Active 3D Fault Rupture Scenario Marker + Wavefronts + Affected City Impact Rings
      if (activeScenarioRef.current.active && activeScenarioRef.current.result) {
        const sc = activeScenarioRef.current.result;
        const rx = lonToX(sc.ruptureEpicenter.lon);
        const rz = latToZ(sc.ruptureEpicenter.lat);
        const rSurfY = iranReliefHeight(sc.ruptureEpicenter.lon, sc.ruptureEpicenter.lat);
        const rHypoY = rSurfY - Math.min(2.6, Math.max(0.28, sc.focalDepthKm * 0.045));

        const scHypoMat = new THREE.MeshStandardMaterial({
          color: 0xdc2626,
          emissive: 0xef4444,
          emissiveIntensity: 1.0,
          roughness: 0.2,
          metalness: 0.2,
        });
        const scHypoMesh = new THREE.Mesh(eqHypoGeo, scHypoMat);
        scHypoMesh.position.set(rx, rHypoY, rz);
        scHypoMesh.scale.setScalar(Math.max(0.22, Math.min(0.48, sc.scenarioMagnitude * 0.06)));
        dynamicGroup.add(scHypoMesh);
        dynamicDisposables.push(scHypoMat);

        const scPlumbGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(rx, rHypoY, rz),
          new THREE.Vector3(rx, rSurfY + 0.08, rz),
        ]);
        const scPlumbMat = new THREE.LineBasicMaterial({ color: 0xdc2626 });
        dynamicGroup.add(new THREE.Line(scPlumbGeo, scPlumbMat));
        dynamicDisposables.push(scPlumbGeo, scPlumbMat);

        if (cfg.showWavefronts) {
          const pMat = new THREE.MeshBasicMaterial({
            color: 0x0284c7,
            transparent: true,
            opacity: 0.85,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          const sMat = new THREE.MeshBasicMaterial({
            color: 0xdc2626,
            transparent: true,
            opacity: 0.78,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          const pRing = new THREE.Mesh(wavefrontGeo, pMat);
          const sRing = new THREE.Mesh(wavefrontGeo, sMat);
          pRing.position.set(rx, rSurfY + 0.075, rz);
          sRing.position.set(rx, rSurfY + 0.07, rz);
          dynamicGroup.add(pRing, sRing);
          dynamicDisposables.push(pMat, sMat);
          eqWavefrontEmitters.push({
            pRing,
            sRing,
            phaseOffset: 0,
            maxRadius: Math.min(8.5, Math.max(3.8, sc.scenarioMagnitude * 1.18)),
          });
        }

        // Highlight top 4 affected cities near the rupturing fault
        for (const cityImp of sc.affectedCities.slice(0, 4)) {
          const cx = lonToX(cityImp.lon);
          const cz = latToZ(cityImp.lat);
          const cy = iranReliefHeight(cityImp.lon, cityImp.lat);
          const cityMat = new THREE.MeshBasicMaterial({
            color: cityImp.mmiNumeric >= 7 ? 0xdc2626 : cityImp.mmiNumeric >= 5.5 ? 0xd97706 : 0x0284c7,
            transparent: true,
            opacity: 0.85,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          const cityRing = new THREE.Mesh(eqRingGeo, cityMat);
          cityRing.position.set(cx, cy + 0.06, cz);
          cityRing.scale.setScalar(1.45);
          dynamicGroup.add(cityRing);
          dynamicDisposables.push(cityMat);
        }
      }

      // Build All Seismic Stations (Composite Multi-Part Towers)
      const stList = stationsRef.current.filter(
        (s) => Number.isFinite(s.latitude) && Number.isFinite(s.longitude)
      );
      if (cfg.showStations && stList.length > 0) {
        const count = stList.length;
        const bases = new THREE.InstancedMesh(baseGeo, baseMat, count);
        const masts = new THREE.InstancedMesh(mastGeo, mastMat, count);
        const domes = new THREE.InstancedMesh(domeGeo, domeMat, count);
        const waveRings = new THREE.InstancedMesh(waveRingGeo, waveRingMat, count);

        bases.castShadow = !isSoftwareGl;
        masts.castShadow = !isSoftwareGl;
        bases.layers.enable(1);
        domes.layers.enable(1);

        const statuses = waveStatusesRef.current;

        for (let i = 0; i < count; i++) {
          const st = stList[i];
          const x = lonToX(st.longitude);
          const z = latToZ(st.latitude);
          const groundY = iranReliefHeight(st.longitude, st.latitude);
          const ws = statuses[st.id];
          const staScale =
            ws?.maxStaLta && ws.maxStaLta > 1
              ? Math.min(2.1, 1 + (ws.maxStaLta - 1) * 0.28)
              : st.isOperational
              ? 1.0
              : 0.76;

          activeStationIndices.push({ station: st, x, y: groundY, z, wave: ws });

          // Pedestal seated flush on ground
          _dummy.position.set(x, groundY + 0.04, z);
          _dummy.scale.set(staScale, 1, staScale);
          _dummy.rotation.set(0, 0, 0);
          _dummy.updateMatrix();
          bases.setMatrixAt(i, _dummy.matrix);

          // Telemetry mast
          const mastH = st.isOperational ? 1.0 * staScale : 0.6;
          _dummy.position.set(x, groundY + 0.08 + 0.21 * mastH, z);
          _dummy.scale.set(1, mastH, 1);
          _dummy.updateMatrix();
          masts.setMatrixAt(i, _dummy.matrix);

          // Sensor dome colored by real wave status
          _dummy.position.set(x, groundY + 0.08 + 0.42 * mastH + 0.08, z);
          _dummy.scale.setScalar(st.isOperational ? 1.05 : 0.72);
          _dummy.updateMatrix();
          domes.setMatrixAt(i, _dummy.matrix);

          const hex = getWaveColorHex(st, ws);
          _color.setHex(hex);
          domes.setColorAt(i, _color);

          // Wave-activity ground ring (full scale on operational / probed stations)
          _dummy.position.set(x, groundY + 0.03, z);
          _dummy.scale.setScalar(st.isOperational || ws ? 1.0 : 0.001);
          _dummy.updateMatrix();
          waveRings.setMatrixAt(i, _dummy.matrix);
          waveRings.setColorAt(i, _color);
        }

        bases.instanceMatrix.needsUpdate = true;
        masts.instanceMatrix.needsUpdate = true;
        domes.instanceMatrix.needsUpdate = true;
        waveRings.instanceMatrix.needsUpdate = true;
        if (domes.instanceColor) domes.instanceColor.needsUpdate = true;
        if (waveRings.instanceColor) waveRings.instanceColor.needsUpdate = true;

        bases.computeBoundingSphere();
        masts.computeBoundingSphere();
        domes.computeBoundingSphere();
        waveRings.frustumCulled = false;

        dynamicGroup.add(bases, masts, domes, waveRings);
        stationBaseInst = bases;
        stationDomeInst = domes;
        stationWaveRingInst = waveRings;
      }

      // Build Earthquakes (Surface Epicenter + Subsurface Depth Sphere + P/S Wavefronts)
      const evList = eventsRef.current
        .filter((e) => Number.isFinite(e.latitude) && Number.isFinite(e.longitude))
        .slice(0, 65);

      if (cfg.showEvents && evList.length > 0) {
        const sortedForWavefront = [...evList].sort((a, b) => b.magnitude - a.magnitude).slice(0, 3);
        const wavefrontIds = new Set(sortedForWavefront.map((e) => e.id));
        if (focusedEventIdRef.current) {
          wavefrontIds.add(focusedEventIdRef.current);
        }

        evList.forEach((ev, idx) => {
          const x = lonToX(ev.longitude);
          const z = latToZ(ev.latitude);
          const surfY = iranReliefHeight(ev.longitude, ev.latitude);
          const hypoY = surfY - Math.min(2.7, Math.max(0.25, ev.depthKm * 0.045));
          const magColor = new THREE.Color(getMagnitudeStyle(ev.magnitude).color);
          const sphereRadius = Math.max(0.11, Math.min(0.42, ev.magnitude * 0.058));

          // Subsurface hypocenter sphere
          const hypoMat = new THREE.MeshStandardMaterial({
            color: magColor,
            emissive: magColor,
            emissiveIntensity: 0.75,
            roughness: 0.25,
            metalness: 0.15,
          });
          const hypoMesh = new THREE.Mesh(eqHypoGeo, hypoMat);
          hypoMesh.position.set(x, hypoY, z);
          hypoMesh.scale.setScalar(sphereRadius);
          hypoMesh.userData = { event: ev };
          hypoMesh.layers.enable(1);
          dynamicGroup.add(hypoMesh);
          eqPickTargets.push(hypoMesh);
          dynamicDisposables.push(hypoMat);

          // Plumb line from hypocenter to surface epicenter
          const lineGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(x, hypoY, z),
            new THREE.Vector3(x, surfY + 0.05, z),
          ]);
          const lineMat = new THREE.LineBasicMaterial({
            color: magColor,
            transparent: true,
            opacity: 0.6,
          });
          const plumb = new THREE.Line(lineGeo, lineMat);
          dynamicGroup.add(plumb);
          dynamicDisposables.push(lineGeo, lineMat);

          // Surface epicenter ring
          const ringMat = new THREE.MeshBasicMaterial({
            color: magColor,
            transparent: true,
            opacity: 0.88,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          const ringMesh = new THREE.Mesh(eqRingGeo, ringMat);
          ringMesh.position.set(x, surfY + 0.04, z);
          ringMesh.scale.setScalar(Math.max(0.8, ev.magnitude * 0.34));
          ringMesh.userData = { event: ev };
          ringMesh.layers.enable(1);
          dynamicGroup.add(ringMesh);
          eqPickTargets.push(ringMesh);
          dynamicDisposables.push(ringMat);

          // Expanding P-wave (ocean blue) and S-wave (amber-orange) rings on top significant earthquakes
          if (cfg.showWavefronts && wavefrontIds.has(ev.id)) {
            const pMat = new THREE.MeshBasicMaterial({
              color: 0x0284c7,
              transparent: true,
              opacity: 0.72,
              side: THREE.DoubleSide,
              depthWrite: false,
            });
            const sMat = new THREE.MeshBasicMaterial({
              color: 0xea580c,
              transparent: true,
              opacity: 0.62,
              side: THREE.DoubleSide,
              depthWrite: false,
            });
            const pRing = new THREE.Mesh(wavefrontGeo, pMat);
            const sRing = new THREE.Mesh(wavefrontGeo, sMat);
            pRing.position.set(x, surfY + 0.055, z);
            sRing.position.set(x, surfY + 0.05, z);
            dynamicGroup.add(pRing, sRing);
            dynamicDisposables.push(pMat, sMat);

            eqWavefrontEmitters.push({
              pRing,
              sRing,
              phaseOffset: idx * 0.31,
              maxRadius: Math.min(7.5, Math.max(2.6, ev.magnitude * 1.15)),
            });
          }
        });
      }
    };

    rebuildDynamicSceneRef.current = rebuildDynamicScene;
    rebuildDynamicScene();

    // Pre-warm shaders on hardware GPUs
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycaster on Layer 1 for station towers & earthquake hypocenters
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved > 6) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointerNdc, camera);
      const pointTargets: THREE.Object3D[] = [...eqPickTargets];
      if (stationDomeInst) pointTargets.push(stationDomeInst);
      if (stationBaseInst) pointTargets.push(stationBaseInst);

      const pointHits = raycaster.intersectObjects(pointTargets, false);
      const hits =
        pointHits.length > 0 ? pointHits : raycaster.intersectObjects(faultPickTargets, false);
      if (hits.length === 0) return;

      const first = hits[0];
      if (first.object.userData?.event) {
        const ev = first.object.userData.event as EarthquakeEvent;
        setFocusedStation(null);
        setFocusedFault(null);
        setFocusedEvent(ev);
        onSelectStationRef.current?.(null);
        onSelectEventRef.current?.(ev);
        return;
      }

      if (
        (first.object === stationDomeInst || first.object === stationBaseInst) &&
        typeof first.instanceId === 'number'
      ) {
        const item = activeStationIndices[first.instanceId];
        if (item) {
          setFocusedFault(null);
          handleInspectSingleStation(item.station);
        }
        return;
      }

      if (first.object.userData?.fault) {
        const fault = first.object.userData.fault as IranMajorFault;
        setFocusedStation(null);
        setFocusedEvent(null);
        setFocusedFault(fault);
        setScenarioFaultId(fault.id);
        setScenarioMag(
          Number(Math.min(fault.maxExpectedMag, Math.max(5.8, fault.maxExpectedMag - 0.4)).toFixed(1))
        );
        onSelectStationRef.current?.(null);
        onSelectEventRef.current?.(null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // ResizeObserver for crisp layout across tabs and mobile rotation
    const handleResize = () => {
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 540;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(container);
    window.addEventListener('resize', handleResize);

    // Animation loop with software-WebGL afterDraw pacing
    let disposed = false;
    let frameId = 0;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    let lastClockUiSync = 0;

    function tick() {
      if (disposed) return;
      const delta = Math.min(0.05, clock.getDelta());
      if (!simPausedRef.current) {
        simTimeRef.current += delta * simSpeedRef.current;
        if (clock.elapsedTime - lastClockUiSync >= 0.2) {
          lastClockUiSync = clock.elapsedTime;
          setSimClockSec(Number((simTimeRef.current * 4.5).toFixed(1)));
        }
      }
      const simT = simTimeRef.current;

      // Smooth damped camera preset transitions
      if (cameraTargetAnimRef.current.active) {
        _vec3A.copy(cameraTargetAnimRef.current.pos);
        _vec3B.copy(cameraTargetAnimRef.current.target);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _vec3A.x, 5.5, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _vec3A.y, 5.5, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _vec3A.z, 5.5, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _vec3B.x, 5.5, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _vec3B.y, 5.5, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _vec3B.z, 5.5, delta);
        if (
          camera.position.distanceTo(_vec3A) < 0.04 &&
          controls.target.distanceTo(_vec3B) < 0.04
        ) {
          cameraTargetAnimRef.current.active = false;
        }
      }

      controls.update();

      // Animate estimated P-wave (6.0 km/s) and S-wave (3.5 km/s) expanding fronts
      for (const em of eqWavefrontEmitters) {
        const pCycle = ((simT * 0.42 + em.phaseOffset) % 1);
        const sCycle = ((simT * 0.245 + em.phaseOffset) % 1);
        const pRad = 0.25 + pCycle * em.maxRadius;
        const sRad = 0.2 + sCycle * em.maxRadius;
        em.pRing.scale.setScalar(pRad);
        em.sRing.scale.setScalar(sRad);
        (em.pRing.material as THREE.MeshBasicMaterial).opacity = (1 - pCycle) * 0.72;
        (em.sRing.material as THREE.MeshBasicMaterial).opacity = (1 - sCycle) * 0.64;
      }

      // Animate station wave-status rings proportionally to real probed STA/LTA
      if (stationWaveRingInst && activeStationIndices.length > 0) {
        for (let i = 0; i < activeStationIndices.length; i++) {
          const item = activeStationIndices[i];
          if (!item.station.isOperational && !item.wave) continue;
          const staRatio = item.wave?.maxStaLta ? Math.min(3.5, item.wave.maxStaLta) : 1.0;
          const speed = item.wave?.level === 'triggered' ? 4.2 : item.wave?.level === 'elevated' ? 2.6 : 1.4;
          const pulse = 1.0 + 0.35 * staRatio * (0.5 + 0.5 * Math.sin(simT * speed + i * 0.6));
          _dummy.position.set(item.x, item.y + 0.035, item.z);
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.setScalar(pulse);
          _dummy.updateMatrix();
          stationWaveRingInst.setMatrixAt(i, _dummy.matrix);
        }
        stationWaveRingInst.instanceMatrix.needsUpdate = true;
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', handleResize);
      clearDynamicGroup();
      for (const d of staticDisposables) d.dispose();
      envTarget?.dispose();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const focusedWave = focusedStation ? waveStatuses[focusedStation.id] : undefined;

  return (
    <div className="space-y-4">
      {/* Real Wave Telemetry Status Summary Bar (outside WebGL canvas) */}
      <div className="seismic-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0B1B36]">
            <Waves className="w-4 h-4 text-blue-700" />
            <span>نقشه سه‌بعدی ایستگاه‌های لرزه‌نگاری ایران و وضعیت زنده امواج (Three.js 3D)</span>
          </div>
          <p className="text-xs text-slate-600">
            موقعیت سه‌بعدی تمامی {waveSummary.total} ایستگاه کشف‌شده روی توپوگرافی ایران، عمق کانونی زمین‌لرزه‌ها، و انتشار امواج P و S — روی هر ایستگاه یا کانون کلیک کنید.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-medium">
          <div className="flex items-center gap-1.5 text-teal-700 font-mono-tech">
            <span className="w-2.5 h-2.5 rounded-sm bg-teal-600 inline-block" />
            <span>آرام: {waveSummary.quiet}</span>
          </div>
          <div className="flex items-center gap-1.5 text-amber-700 font-mono-tech">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" />
            <span>نوسان: {waveSummary.elevated}</span>
          </div>
          <div className="flex items-center gap-1.5 text-red-700 font-mono-tech">
            <span className="w-2.5 h-2.5 rounded-sm bg-red-600 inline-block" />
            <span>تحریک: {waveSummary.triggered}</span>
          </div>
          <div className="flex items-center gap-1.5 text-blue-700 font-mono-tech">
            <span className="w-2.5 h-2.5 rounded-sm bg-sky-600 inline-block" />
            <span>عملیاتی: {waveSummary.operationalOpen}</span>
          </div>
        </div>
      </div>

      {/* 3D Viewport Frame with Collapsible Bottom Dock (zero backdrop-blur over WebGL) */}
      <div className="relative rounded-2xl border border-blue-200 bg-[#EDF4FF] shadow-[0_12px_36px_-18px_rgba(29,78,216,0.2)] overflow-hidden min-h-[460px] h-[64vh] sm:h-[580px] lg:h-[640px]">
        {/* Isolated WebGL Mount */}
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

        {/* Compact Top-Right Spec Legend (solid white bg, clearly distinguishing observed vs estimated) */}
        <div className="pointer-events-none absolute top-3 right-3 rounded-xl bg-white/95 border border-blue-200 px-3.5 py-2.5 text-[11px] text-slate-700 shadow-sm space-y-1 max-w-lg">
          <div className="font-bold text-[#0B1B36]">راهنمای علمی سه‌بعدی (مشاهده واقعی در برابر مدل‌سازی)</div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-teal-600" /> آرام (مشاهده)</span>
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-500" /> نوسان (مشاهده)</span>
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-600" /> گسل معکوس / تحریک</span>
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-600" /> گسل امتدادلغز</span>
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-violet-600" /> گسل مایل</span>
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-sky-600" /> موج P (برآورد)</span>
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-orange-600" /> موج S (برآورد)</span>
          </div>
          <div className="text-[10px] text-slate-500">
            کانون‌ها و ایستگاه‌ها از USGS/EarthScope واقعی؛ صفحات شیب‌دار گسل‌های اصلی، توپوگرافی و امواج (Vp=6.0 / Vs=3.5 km/s) مدل‌سازی علمی هستند.
          </div>
        </div>

        {/* Collapsible Bottom Control Dock */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-[min(1040px,96%)] flex flex-col items-center">
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-t-xl bg-white border border-b-0 border-blue-200 px-4 py-1 text-[11px] font-semibold text-blue-700 hover:text-blue-900 shadow-xs cursor-pointer"
          >
            {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            <span>{dockOpen ? 'پنهان کردن کنترل‌ها' : 'نمایش کنترل‌های سه‌بعدی'}</span>
          </button>

          {dockOpen && (
            <div className="w-full rounded-2xl bg-white border border-blue-200 px-4 py-2.5 shadow-lg space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                {/* Camera Presets */}
                <div className="flex flex-wrap items-center gap-1">
                  {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => selectCameraPreset(id)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        cameraPreset === id
                          ? 'bg-blue-700 text-white'
                          : 'text-slate-600 hover:bg-blue-50 hover:text-blue-700'
                      }`}
                    >
                      {CAMERA_PRESETS[id].labelFa}
                    </button>
                  ))}
                </div>

                {/* Layer Toggles & Wave Probe */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowFaults((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer whitespace-nowrap shrink-0 ${
                      showFaults ? 'bg-red-50 border-red-300 text-red-800' : 'bg-slate-50 border-slate-200 text-slate-500'
                    }`}
                  >
                    <Flame className="w-3 h-3" />
                    <span>گسل‌های اصلی ({IRAN_MAJOR_FAULTS.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowStations((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer whitespace-nowrap shrink-0 ${
                      showStations ? 'bg-teal-50 border-teal-300 text-teal-800' : 'bg-slate-50 border-slate-200 text-slate-500'
                    }`}
                  >
                    <Radio className="w-3 h-3" />
                    <span>ایستگاه‌ها</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowEvents((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer whitespace-nowrap shrink-0 ${
                      showEvents ? 'bg-amber-50 border-amber-300 text-amber-800' : 'bg-slate-50 border-slate-200 text-slate-500'
                    }`}
                  >
                    <Layers className="w-3 h-3" />
                    <span>کانون‌های عمقی</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowWavefronts((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer whitespace-nowrap shrink-0 ${
                      showWavefronts ? 'bg-sky-50 border-sky-300 text-sky-800' : 'bg-slate-50 border-slate-200 text-slate-500'
                    }`}
                  >
                    <Waves className="w-3 h-3" />
                    <span>امواج P/S</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCityLabels((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer whitespace-nowrap shrink-0 ${
                      showCityLabels ? 'bg-blue-50 border-blue-200 text-blue-800' : 'bg-slate-50 border-slate-200 text-slate-500'
                    }`}
                  >
                    <Eye className="w-3 h-3" />
                    <span>شهرها</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleProbeWaves}
                    disabled={probingWaves}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    <span>{probingWaves ? 'در حال پایش امواج...' : 'پایش وضعیت امواج'}</span>
                  </button>
                </div>
              </div>

              {/* Wave Propagation Playback Controls (Pause / Replay / Speed) */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-blue-50 text-[11px]">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-600">شبیه‌سازی انتشار جبهه موج:</span>
                  <button
                    type="button"
                    onClick={() => setSimPaused((p) => !p)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F4F8FF] border border-blue-200 text-blue-800 font-semibold hover:bg-blue-50 cursor-pointer"
                  >
                    {simPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                    <span>{simPaused ? 'ادامه' : 'توقف'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleReplaySimulation}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F4F8FF] border border-blue-200 text-blue-800 font-semibold hover:bg-blue-50 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>پخش مجدد</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-slate-500">سرعت شبیه‌سازی:</span>
                  <div className="inline-flex rounded-lg bg-[#F4F8FF] border border-blue-100 p-0.5 font-mono-tech">
                    {[0.25, 0.5, 1, 2, 4].map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => setSimSpeed(spd)}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold cursor-pointer ${
                          simSpeed === spd ? 'bg-blue-700 text-white' : 'text-slate-600 hover:text-blue-700'
                        }`}
                      >
                        {spd}×
                      </button>
                    ))}
                  </div>
                  <span className="font-mono-tech text-blue-700 font-semibold">
                    t = {simClockSec.toFixed(1)} s
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Selected Station Wave Status or Earthquake Inspector Panel (below canvas) */}
      {(focusedStation || focusedEvent) && (
        <div className="seismic-panel rounded-2xl p-6 space-y-4">
          {focusedStation && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs text-blue-700 font-semibold font-mono-tech">
                    <span>{focusedStation.id}</span>
                    <span aria-hidden="true">·</span>
                    <span>{focusedStation.latitude.toFixed(4)}°N, {focusedStation.longitude.toFixed(4)}°E</span>
                    <span aria-hidden="true">·</span>
                    <span>ارتفاع {focusedStation.elevationM} m</span>
                  </div>
                  <h3 className="text-base font-bold text-[#0B1B36] mt-1">{focusedStation.name}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setFocusedStation(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                  aria-label="بستن"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-3 border-t border-blue-100 text-xs">
                <div>
                  <span className="text-[11px] text-slate-500 block">وضعیت فعلی امواج</span>
                  <span className="font-bold text-blue-800 mt-0.5 block">
                    {focusedWave?.levelLabelFa || focusedStation.operationalStatusFa}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">نسبت STA/LTA</span>
                  <span className="font-mono-tech text-lg font-bold text-[#0B1B36] mt-0.5 block">
                    {focusedWave?.maxStaLta !== null && focusedWave?.maxStaLta !== undefined
                      ? focusedWave.maxStaLta
                      : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">بیشینه دامنه / RMS</span>
                  <span className="font-mono-tech text-sm font-bold text-teal-700 mt-0.5 block">
                    {focusedWave?.peakAmplitude !== null && focusedWave?.peakAmplitude !== undefined
                      ? `${focusedWave.peakAmplitude} / ${focusedWave.rmsAmplitude}`
                      : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">فرکانس غالب</span>
                  <span className="font-mono-tech text-lg font-bold text-amber-700 mt-0.5 block">
                    {focusedWave?.dominantFrequencyHz !== null && focusedWave?.dominantFrequencyHz !== undefined
                      ? `${focusedWave.dominantFrequencyHz} Hz`
                      : '—'}
                  </span>
                </div>
              </div>

              {/* Real miniSEED Sparkline if waveform samples retrieved */}
              {focusedWave?.previewSamples && focusedWave.previewSamples.length > 2 && (
                <div className="rounded-xl bg-[#F4F8FF] border border-blue-100 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-600">
                    <span className="font-semibold">شکل‌موج واقعی ثبت‌شده (EarthScope Dataselect miniSEED)</span>
                    <span className="font-mono-tech text-blue-700 font-semibold">{focusedWave.sampleRateHz} Hz</span>
                  </div>
                  <MiniWaveSparkline samples={focusedWave.previewSamples} />
                </div>
              )}

              {onAnalyzeStationWaveform && focusedStation.dataAvailability === 'waveform_permitted' && (
                <button
                  type="button"
                  onClick={() => onAnalyzeStationWaveform(focusedStation)}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 px-4 py-2.5 text-xs font-semibold text-white cursor-pointer transition-colors"
                >
                  <Activity className="w-4 h-4" />
                  <span>باز کردن تحلیلگر کامل شکل‌موج و طیف فرکانسی</span>
                </button>
              )}
            </div>
          )}

          {focusedEvent && (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs text-amber-700 font-semibold font-mono-tech">
                  M {focusedEvent.magnitude.toFixed(1)} · عمق کانونی {focusedEvent.depthKm} km · {focusedEvent.provinceFa || 'ایران'}
                </div>
                <h3 className="text-base font-bold text-[#0B1B36]">{focusedEvent.place}</h3>
                <p className="text-xs text-slate-500">
                  زمان وقوع: {formatPersianDateTime(focusedEvent.originTime)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFocusedEvent(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Major Iranian Fault Layer & 3D Rupture Scenario Panel (below canvas) */}
      <section className="seismic-panel rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#0B1B36] flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-red-600" />
              <span>لایه گسل‌های اصلی ایران و شبیه‌ساز سه‌بعدی سناریوی گسیختگی</span>
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              روی هر گسل در صحنه سه‌بعدی کلیک کنید یا گسل مورد نظر را انتخاب و سناریوی گسیختگی و انتشار امواج P/S را روی توپوگرافی ایران اجرا کنید.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={scenarioFaultId}
              onChange={(e) => {
                const found = IRAN_MAJOR_FAULTS.find((f) => f.id === e.target.value);
                if (found) handleSelectFaultFromUi(found, scenarioActive);
              }}
              className="rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs font-semibold text-[#0B1B36]"
            >
              {IRAN_MAJOR_FAULTS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nameFa} — {f.zoneFa} (Mmax {f.maxExpectedMag.toFixed(1)})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                if (scenarioActive) {
                  setScenarioActive(false);
                } else {
                  const found = IRAN_MAJOR_FAULTS.find((f) => f.id === scenarioFaultId);
                  if (found) handleSelectFaultFromUi(found, true);
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                scenarioActive
                  ? 'bg-red-600 hover:bg-red-700 text-white'
                  : 'bg-blue-700 hover:bg-blue-800 text-white'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>
                {scenarioActive ? 'توقف سناریوی گسیختگی' : 'اجرای سناریوی گسیختگی سه‌بعدی'}
              </span>
            </button>
            {activeScenarioResult && (
              <ReportExportButtons
                compact
                buildSpec={(): StructuredReportSpec => {
                  const res = activeScenarioResult;
                  return {
                    filenameBase: `seismo-iran-fault-${res.fault.id}`,
                    titleFa: `گزارش سناریوی گسیختگی سه‌بعدی گسل ${res.fault.nameFa} (Mw ${res.scenarioMagnitude.toFixed(1)})`,
                    subtitleFa:
                      'لرزه‌نگار ایران (SEISMO IRAN) · انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)',
                    metaLines: [
                      `گسل: ${res.fault.nameFa} (${res.fault.nameEn}) · پهنه: ${res.fault.zoneFa} · سازوکار: ${res.fault.mechanismLabelFa}`,
                      `بزرگای سناریو: Mw ${res.scenarioMagnitude.toFixed(1)} · ژرفای کانونی: ${res.focalDepthKm} km · نرخ لغزش: ${res.fault.slipRateMmYr} mm/yr · صدور: ${formatPersianDateTime(new Date().toISOString())}`,
                    ],
                    kpis: [
                      {
                        label: 'طول گسیختگی سطحی',
                        value: `${res.surfaceRuptureLengthKm} km`,
                        sub: `طول کل گسل: ${res.fault.lengthKm} km`,
                        tone: 'navy',
                      },
                      {
                        label: 'مساحت و لغزش میانگین',
                        value: `${res.ruptureAreaKm2} km²`,
                        sub: `لغزش: ${res.meanSlipMeters} m`,
                        tone: 'blue',
                      },
                      {
                        label: 'بیشینه بزرگای گسل',
                        value: `Mmax ${res.fault.maxExpectedMag.toFixed(1)}`,
                        sub: `شیب ${res.fault.dipDeg}° (${res.fault.dipDirectionLabelFa})`,
                        tone: 'amber',
                      },
                      {
                        label: 'پس‌لرزه انتظاری M≥4',
                        value: `۲۴س: ${res.expectedAftershocksM4_24h}`,
                        sub: `۷ روز: ${res.expectedAftershocksM4_7d} رخداد`,
                        tone: 'rose',
                      },
                    ],
                    sections: [
                      {
                        title: 'مشخصات هندسی و لرزه‌زمین‌ساختی گسل',
                        bullets: [
                          `سوابق تاریخی لرزه‌ای گسل: ${res.fault.historicalQuakesFa}`,
                          `توضیحات زمین‌ساختی: ${res.fault.notesFa}`,
                        ],
                      },
                      {
                        title: `تاثیر لرزش و فرصت هشدار در شهرهای پیرامون (${res.affectedCities.length} شهر)`,
                        table: {
                          headers: ['شهر', 'استان', 'R_JB (km)', 'PGA (g)', 'PGV (cm/s)', 'MMI', 'فرصت هشدار'],
                          rtlCols: [0, 1],
                          colWeights: [1.3, 1.3, 0.9, 0.9, 1, 0.8, 1],
                          rows: res.affectedCities.map((c) => [
                            c.cityNameFa,
                            c.provinceFa,
                            String(c.surfaceDistanceKm),
                            c.pgaG.toFixed(3),
                            String(c.pgvCmPerSec),
                            c.mmiRoman,
                            c.warningLeadSec > 0 ? `+${c.warningLeadSec.toFixed(1)}s` : 'کور',
                          ]),
                        },
                      },
                    ],
                    methodologyNoteFa: res.methodologyNoteFa,
                    dataSourceFooterFa: 'مدل گسل‌های فعال ایران · Wells & Coppersmith (1994)',
                  };
                }}
              />
            )}
          </div>
        </div>

        {activeScenarioResult && (
          <div className="space-y-4 pt-3 border-t border-blue-100">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-[#F8FBFF] border border-blue-100 rounded-xl p-4 text-xs">
              <div className="space-y-1">
                <div className="font-bold text-[#0B1B36] text-sm">
                  {activeScenarioResult.fault.nameFa} ({activeScenarioResult.fault.nameEn})
                </div>
                <div className="text-slate-600">
                  {activeScenarioResult.fault.mechanismLabelFa} · {activeScenarioResult.fault.dipDirectionLabelFa} (شیب{' '}
                  <span className="font-mono-tech tabular-nums">{activeScenarioResult.fault.dipDeg}°</span>)
                </div>
                <div className="text-[11px] text-slate-500">
                  تاریخچه: {activeScenarioResult.fault.historicalQuakesFa}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  بزرگای سناریو (Mw):{' '}
                  <strong className="font-mono-tech tabular-nums text-red-700">
                    M {scenarioMag.toFixed(1)}
                  </strong>{' '}
                  <span className="text-slate-400">
                    (حداکثر توان گسل: {activeScenarioResult.fault.maxExpectedMag.toFixed(1)})
                  </span>
                </label>
                <input
                  type="range"
                  min={5.0}
                  max={Math.max(7.5, activeScenarioResult.fault.maxExpectedMag)}
                  step={0.1}
                  value={scenarioMag}
                  onChange={(e) => {
                    setScenarioMag(Number(e.target.value));
                    if (!scenarioActive) setScenarioActive(true);
                  }}
                  className="w-full accent-red-600"
                />
                <div className="text-[11px] text-slate-500 mt-1 font-mono-tech tabular-nums">
                  طول گسل: {activeScenarioResult.fault.lengthKm} km · نرخ لغزش:{' '}
                  {activeScenarioResult.fault.slipRateMmYr} mm/yr
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  ژرفای کانونی گسیختگی:{' '}
                  <strong className="font-mono-tech tabular-nums text-blue-700">
                    {scenarioDepthKm} km
                  </strong>
                </label>
                <input
                  type="range"
                  min={5}
                  max={35}
                  step={1}
                  value={scenarioDepthKm}
                  onChange={(e) => {
                    setScenarioDepthKm(Number(e.target.value));
                    if (!scenarioActive) setScenarioActive(true);
                  }}
                  className="w-full accent-blue-700"
                />
                <div className="text-[11px] text-slate-500 mt-1 font-mono-tech tabular-nums">
                  طول گسیختگی سطحی: {activeScenarioResult.surfaceRuptureLengthKm} km · لغزش میانگین:{' '}
                  {activeScenarioResult.meanSlipMeters} m
                </div>
              </div>
            </div>

            {activeScenarioResult.affectedCities.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-blue-100">
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#F4F8FF] text-slate-600 border-b border-blue-100">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">شهر متأثر (شعاع ۲۴۰ km)</th>
                      <th className="py-2.5 px-3 font-semibold">فاصله از گسل</th>
                      <th className="py-2.5 px-3 font-semibold">رسیدن موج P</th>
                      <th className="py-2.5 px-3 font-semibold">رسیدن موج S</th>
                      <th className="py-2.5 px-3 font-semibold">شتاب برآوردی (PGA)</th>
                      <th className="py-2.5 px-3 font-semibold">شدت مرکالی (MMI)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-50 bg-white">
                    {activeScenarioResult.affectedCities.slice(0, 6).map((c) => (
                      <tr key={c.cityId} className="hover:bg-[#F8FBFF]">
                        <td className="py-2.5 px-3 font-bold text-[#0B1B36]">
                          {c.cityNameFa}{' '}
                          <span className="font-normal text-[11px] text-slate-500">
                            ({c.provinceFa})
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono-tech tabular-nums text-slate-700">
                          {c.surfaceDistanceKm} km
                        </td>
                        <td className="py-2.5 px-3 font-mono-tech tabular-nums text-sky-700">
                          {c.pWaveArrivalSec} s
                        </td>
                        <td className="py-2.5 px-3 font-mono-tech tabular-nums text-amber-700">
                          {c.sWaveArrivalSec} s
                        </td>
                        <td className="py-2.5 px-3 font-mono-tech tabular-nums font-bold text-red-700">
                          {c.pgaG} g ({(c.pgaG * 100).toFixed(1)}% g)
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">
                          <span className="font-mono-tech font-bold text-[#0B1B36]">{c.mmiRoman}</span>{' '}
                          · {c.shakingLabelFa}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};

function MiniWaveSparkline({ samples }: { samples: number[] }) {
  const min = Math.min(...samples);
  const max = Math.max(...samples);
  const range = max - min || 1;
  const w = 600;
  const h = 56;
  const points = samples
    .map((v, i) => {
      const x = (i / (samples.length - 1)) * w;
      const y = h - ((v - min) / range) * (h - 8) - 4;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-14 overflow-visible">
      <polyline
        fill="none"
        stroke="#0284C7"
        strokeWidth="1.8"
        points={points}
      />
    </svg>
  );
}
