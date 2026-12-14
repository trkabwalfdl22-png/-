import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  AlertTriangle,
  Compass,
  ExternalLink,
  Layers,
  MapPin,
  Radio,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import { IRAN_BORDER_COORDS } from '../data/iranGeo';
import {
  readCachedDataset,
  readUserPreferences,
  updateUserPreferences,
  writeCachedDataset,
} from '../services/clientStorage';
import { computeFaultProximity, radiatedEnergyJoules } from '../services/seismicAnalysisEngine';
import type { EarthquakeEvent, FaultGeoJson, SeismicStation } from '../types/seismic';
import { formatPersianDateTime, formatUtcTime, getMagnitudeStyle } from '../utils/formatters';

type TileLayerMode = 'dark' | 'osm' | 'topo';
type RegionPreset = 'all' | 'north' | 'zagros' | 'east' | 'south' | 'central';

const REGION_PRESETS: Record<
  RegionPreset,
  { labelFa: string; center: [number, number]; zoom: number; filter?: (lat: number, lon: number) => boolean }
> = {
  all: { labelFa: 'سراسر ایران', center: [32.4279, 53.688], zoom: 5 },
  north: {
    labelFa: 'شمال و البرز',
    center: [36.4, 51.4],
    zoom: 6,
    filter: (lat) => lat >= 34.8,
  },
  zagros: {
    labelFa: 'غرب و زاگرس',
    center: [33.0, 48.0],
    zoom: 6,
    filter: (lat, lon) => lon <= 51.5 && lat >= 29.0 && lat <= 36.5,
  },
  east: {
    labelFa: 'شرق و خراسان',
    center: [34.5, 59.0],
    zoom: 6,
    filter: (_, lon) => lon >= 56.5,
  },
  south: {
    labelFa: 'جنوب، خلیج فارس و مکران',
    center: [27.5, 55.5],
    zoom: 6,
    filter: (lat) => lat <= 29.8,
  },
  central: {
    labelFa: 'ایران مرکزی',
    center: [32.4, 53.0],
    zoom: 6,
    filter: (lat, lon) => lat > 29.8 && lat < 35.2 && lon > 50.0 && lon < 56.5,
  },
};

const TILE_LAYERS: Record<
  TileLayerMode,
  { labelFa: string; url: string; attribution: string; maxNativeZoom: number }
> = {
  osm: {
    labelFa: 'OpenStreetMap (استاندارد)',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    maxNativeZoom: 19,
  },
  dark: {
    labelFa: 'تیره علمی (CARTO / OSM)',
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
    maxNativeZoom: 18,
  },
  topo: {
    labelFa: 'توپوگرافی (OpenTopoMap)',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors, SRTM | &copy; OpenTopoMap',
    maxNativeZoom: 17,
  },
};

function isValidCoord(lat: number, lon: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

interface SeismicMapProps {
  events: EarthquakeEvent[];
  stations: SeismicStation[];
  selectedEvent: EarthquakeEvent | null;
  selectedStation: SeismicStation | null;
  onSelectEvent: (ev: EarthquakeEvent | null) => void;
  onSelectStation: (st: SeismicStation | null) => void;
  timeWindow: '1h' | '24h' | '7d' | '30d';
  onTimeWindowChange: (w: '1h' | '24h' | '7d' | '30d') => void;
  minMag: number;
  onMinMagChange: (m: number) => void;
  onAnalyzeStationWaveform?: (station: SeismicStation) => void;
  onSwitchTo3D?: () => void;
  compact?: boolean;
}

export const SeismicMap: React.FC<SeismicMapProps> = ({
  events,
  stations,
  selectedEvent,
  selectedStation,
  onSelectEvent,
  onSelectStation,
  timeWindow,
  onTimeWindowChange,
  minMag,
  onMinMagChange,
  onAnalyzeStationWaveform,
  onSwitchTo3D,
  compact = false,
}) => {
  const [savedPrefs] = useState(() => readUserPreferences());
  const [tileMode, setTileMode] = useState<TileLayerMode>(savedPrefs.tileMode || 'osm');
  const [regionPreset, setRegionPreset] = useState<RegionPreset>(savedPrefs.regionPreset || 'all');
  const [showStations, setShowStations] = useState<boolean>(savedPrefs.showStations ?? true);
  const [showEvents, setShowEvents] = useState<boolean>(savedPrefs.showEvents ?? true);
  const [showFaults, setShowFaults] = useState<boolean>(savedPrefs.showFaults ?? false);
  const [showDensity, setShowDensity] = useState<boolean>(savedPrefs.showDensity ?? false);
  const [verifiedFaults, setVerifiedFaults] = useState<FaultGeoJson | null>(null);
  const [faultError, setFaultError] = useState<string | null>(null);
  const [tileLoadError, setTileLoadError] = useState<boolean>(false);
  const [tileRetryNonce, setTileRetryNonce] = useState<number>(0);

  useEffect(() => {
    updateUserPreferences({ tileMode, regionPreset, showStations, showEvents, showFaults, showDensity });
  }, [tileMode, regionPreset, showStations, showEvents, showFaults, showDensity]);

  useEffect(() => {
    readCachedDataset<FaultGeoJson>('custom_faults_geojson').then((cached) => {
      if (cached?.data && Array.isArray(cached.data.features)) {
        setVerifiedFaults(cached.data);
      }
    });
  }, []);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const densityLayerRef = useRef<L.LayerGroup | null>(null);
  const eventsLayerRef = useRef<L.LayerGroup | null>(null);
  const stationsLayerRef = useRef<L.LayerGroup | null>(null);
  const faultsLayerRef = useRef<L.GeoJSON | null>(null);
  const selectionRingLayerRef = useRef<L.LayerGroup | null>(null);

  const onSelectEventRef = useRef(onSelectEvent);
  const onSelectStationRef = useRef(onSelectStation);
  onSelectEventRef.current = onSelectEvent;
  onSelectStationRef.current = onSelectStation;

  const filteredEvents = useMemo(() => {
    const preset = REGION_PRESETS[regionPreset];
    return events.filter((e) => {
      if (e.magnitude < minMag) return false;
      if (preset.filter && !preset.filter(e.latitude, e.longitude)) return false;
      return true;
    });
  }, [events, minMag, regionPreset]);

  const filteredStations = useMemo(() => {
    const preset = REGION_PRESETS[regionPreset];
    return stations.filter((s) => {
      if (preset.filter && !preset.filter(s.latitude, s.longitude)) return false;
      return true;
    });
  }, [stations, regionPreset]);

  // Initialize Leaflet Map once with ResizeObserver & touch gesture support
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapInstanceRef.current) return;

    const map = L.map(container, {
      center: [32.4279, 53.688],
      zoom: 5,
      minZoom: 4,
      maxZoom: 16,
      maxBounds: [
        [12.0, 25.0],
        [52.0, 82.0],
      ],
      maxBoundsViscosity: 0.65,
      zoomControl: true,
      dragging: true,
      touchZoom: true,
      scrollWheelZoom: true,
      doubleClickZoom: true,
      boxZoom: true,
      zoomAnimation: true,
      fadeAnimation: true,
      markerZoomAnimation: true,
    });

    // Subtle Iran border polygon reference
    const borderLatLngs = IRAN_BORDER_COORDS.map(([lon, lat]) => [lat, lon] as [number, number]);
    L.polygon(borderLatLngs, {
      color: '#0EA5E9',
      weight: 1.75,
      opacity: 0.6,
      dashArray: '5 5',
      fillColor: '#0284C7',
      fillOpacity: 0.05,
      interactive: false,
    }).addTo(map);

    densityLayerRef.current = L.layerGroup().addTo(map);
    stationsLayerRef.current = L.layerGroup().addTo(map);
    eventsLayerRef.current = L.layerGroup().addTo(map);
    selectionRingLayerRef.current = L.layerGroup().addTo(map);

    mapInstanceRef.current = map;

    // Ensure proper Leaflet sizing after initial paint and on container resize
    const rafId = requestAnimationFrame(() => map.invalidateSize({ animate: false }));
    const initTimer = setTimeout(() => map.invalidateSize({ animate: false }), 180);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        map.invalidateSize({ animate: false });
      });
      resizeObserver.observe(container);
    }

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(initTimer);
      resizeObserver?.disconnect();
      map.remove();
      mapInstanceRef.current = null;
      tileLayerRef.current = null;
      densityLayerRef.current = null;
      eventsLayerRef.current = null;
      stationsLayerRef.current = null;
      faultsLayerRef.current = null;
      selectionRingLayerRef.current = null;
    };
  }, []);

  // Update Base Tile Layer (OpenStreetMap Standard / CARTO / OpenTopoMap - 0 API keys)
  // Configured to avoid excessive tile requests and gracefully surface tile errors
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    setTileLoadError(false);
    let loadedTileCount = 0;
    let errorTileCount = 0;

    const cfg = TILE_LAYERS[tileMode];
    const layer = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxNativeZoom: cfg.maxNativeZoom,
      maxZoom: 16,
      minZoom: 4,
      updateWhenIdle: true,
      updateWhenZooming: false,
      keepBuffer: 2,
      crossOrigin: true,
    });

    layer.on('tileload', () => {
      loadedTileCount += 1;
      setTileLoadError(false);
    });

    layer.on('tileerror', () => {
      errorTileCount += 1;
      if (loadedTileCount === 0 && errorTileCount >= 4) {
        setTileLoadError(true);
      }
    });

    tileLayerRef.current = layer.addTo(map);
  }, [tileMode, tileRetryNonce]);

  // Invalidate Leaflet layout when side drawer opens/closes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const t = setTimeout(() => {
      map.invalidateSize({ animate: false });
    }, 120);
    return () => clearTimeout(t);
  }, [selectedEvent?.id, selectedStation?.id]);

  // Update Spatial Earthquake Density Layer (computed strictly from filteredEvents)
  useEffect(() => {
    const layer = densityLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (!showDensity || filteredEvents.length === 0) return;

    const cellDeg = 0.7;
    const cells = new Map<string, { lat: number; lon: number; count: number; maxMag: number; energy: number }>();
    for (const ev of filteredEvents) {
      if (!isValidCoord(ev.latitude, ev.longitude)) continue;
      const latBin = Math.floor(ev.latitude / cellDeg) * cellDeg + cellDeg / 2;
      const lonBin = Math.floor(ev.longitude / cellDeg) * cellDeg + cellDeg / 2;
      const key = `${latBin.toFixed(2)}_${lonBin.toFixed(2)}`;
      const prev = cells.get(key);
      const eJ = radiatedEnergyJoules(ev.magnitude);
      if (!prev) {
        cells.set(key, { lat: latBin, lon: lonBin, count: 1, maxMag: ev.magnitude, energy: eJ });
      } else {
        prev.count += 1;
        prev.energy += eJ;
        if (ev.magnitude > prev.maxMag) prev.maxMag = ev.magnitude;
      }
    }

    const maxCount = Math.max(1, ...Array.from(cells.values()).map((c) => c.count));
    for (const cell of cells.values()) {
      const intensity = cell.count / maxCount;
      const fillColor =
        intensity >= 0.7 ? '#DC2626' : intensity >= 0.4 ? '#EA580C' : intensity >= 0.2 ? '#0284C7' : '#38BDF8';
      const circle = L.circle([cell.lat, cell.lon], {
        radius: 36000 + intensity * 26000,
        color: fillColor,
        weight: 1,
        opacity: 0.45,
        fillColor,
        fillOpacity: 0.14 + intensity * 0.26,
      });
      circle.bindPopup(
        `<div dir="rtl" style="min-width:170px;text-align:right">
          <div style="font-weight:700;color:#0B1B36;">سلول چگالی لرزه‌ای (${cellDeg}°×${cellDeg}°)</div>
          <div style="font-size:11px;color:#475569;margin-top:4px;">
            تعداد رخداد: <strong style="color:#0284C7;">${cell.count}</strong><br/>
            بیشینه بزرگا: <strong>M ${cell.maxMag.toFixed(1)}</strong><br/>
            انرژی تجمعی: <span style="font-family:'JetBrains Mono',monospace;">10^${Math.log10(cell.energy).toFixed(1)} J</span>
          </div>
        </div>`
      );
      circle.addTo(layer);
    }
  }, [filteredEvents, showDensity]);

  // Update Earthquake Markers (Distinct geometry symbols by magnitude tier)
  useEffect(() => {
    const layer = eventsLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (!showEvents) return;

    for (const ev of filteredEvents) {
      if (!isValidCoord(ev.latitude, ev.longitude)) continue;
      const style = getMagnitudeStyle(ev.magnitude);
      const isSelected = selectedEvent?.id === ev.id;
      const stroke = isSelected ? '#1D4ED8' : '#FFFFFF';
      const strokeW = isSelected ? 2.4 : 1.5;

      let marker: L.Layer;
      if (ev.magnitude >= 6.0) {
        // 8-point seismic star symbol for M >= 6.0
        const s = 26;
        marker = L.marker([ev.latitude, ev.longitude], {
          icon: L.divIcon({
            className: 'seismo-eq-star',
            html: `<svg width="${s}" height="${s}" viewBox="0 0 24 24" style="display:block;filter:drop-shadow(0 2px 4px rgba(15,23,42,0.4))"><polygon points="12,1 14.8,8.2 22.5,8.5 16.5,13.3 18.6,21 12,16.5 5.4,21 7.5,13.3 1.5,8.5 9.2,8.2" fill="${style.color}" stroke="${stroke}" stroke-width="${strokeW}"/></svg>`,
            iconSize: [s, s],
            iconAnchor: [s / 2, s / 2],
          }),
        });
      } else if (ev.magnitude >= 5.0) {
        // Diamond symbol for M 5.0 - 5.9
        const s = 22;
        marker = L.marker([ev.latitude, ev.longitude], {
          icon: L.divIcon({
            className: 'seismo-eq-diamond',
            html: `<svg width="${s}" height="${s}" viewBox="0 0 22 22" style="display:block;filter:drop-shadow(0 1px 3px rgba(15,23,42,0.35))"><polygon points="11,2 20,11 11,20 2,11" fill="${style.color}" stroke="${stroke}" stroke-width="${strokeW}"/></svg>`,
            iconSize: [s, s],
            iconAnchor: [s / 2, s / 2],
          }),
        });
      } else {
        const radius = Math.max(6, Math.min(16, ev.magnitude * 2.9));
        marker = L.circleMarker([ev.latitude, ev.longitude], {
          radius,
          color: stroke,
          weight: strokeW,
          opacity: 0.95,
          fillColor: style.color,
          fillOpacity: 0.88,
        });
      }

      const popupHtml = `
        <div dir="rtl" style="min-width:190px;text-align:right">
          <div style="font-weight:700;color:${style.color};font-family:'JetBrains Mono',monospace;">
            M ${ev.magnitude.toFixed(1)} · ${style.labelFa}
          </div>
          <div style="margin-top:4px;font-weight:700;color:#0B1B36;">${ev.place}</div>
          <div style="margin-top:4px;font-size:11px;color:#475569;">
            عمق: <span style="font-family:'JetBrains Mono',monospace;color:#0F172A;">${ev.depthKm} km</span><br/>
            زمان: ${formatPersianDateTime(ev.originTime)}
          </div>
        </div>
      `;
      marker.bindPopup(popupHtml);
      marker.on('click', () => {
        onSelectStationRef.current(null);
        onSelectEventRef.current(ev);
      });
      marker.addTo(layer);
    }
  }, [filteredEvents, showEvents, selectedEvent?.id]);

  // Update Seismic Station Markers
  useEffect(() => {
    const layer = stationsLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (!showStations) return;

    for (const st of filteredStations) {
      if (!isValidCoord(st.latitude, st.longitude)) continue;
      const fill = st.isOperational ? '#0D9488' : '#64748B';
      const isSelected = selectedStation?.id === st.id;
      const size = isSelected ? 17 : 13;

      const icon = L.divIcon({
        className: 'seismo-station-marker',
        html: `<svg width="${size}" height="${size}" viewBox="0 0 16 16" style="display:block;filter:drop-shadow(0 1px 2px rgba(15,23,42,0.35))"><polygon points="8,1 15,14 1,14" fill="${fill}" stroke="${isSelected ? '#1D4ED8' : '#FFFFFF'}" stroke-width="${isSelected ? 2.2 : 1.4}"/></svg>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      const marker = L.marker([st.latitude, st.longitude], { icon });
      const popupHtml = `
        <div dir="rtl" style="min-width:180px;text-align:right">
          <div style="font-family:'JetBrains Mono',monospace;font-weight:700;color:#0284C7;">
            ${st.network}.${st.code}
          </div>
          <div style="margin-top:3px;font-weight:700;color:#0B1B36;">${st.name}</div>
          <div style="margin-top:4px;font-size:11px;color:#475569;">
            ارتفاع: ${st.elevationM} m<br/>
            وضعیت: ${st.operationalStatusFa}
          </div>
        </div>
      `;
      marker.bindPopup(popupHtml);
      marker.on('click', () => {
        onSelectEventRef.current(null);
        onSelectStationRef.current(st);
      });
      marker.addTo(layer);
    }
  }, [filteredStations, showStations, selectedStation?.id]);

  // Verified Active Faults Layer (only when user provides verified GeoJSON)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (faultsLayerRef.current) {
      map.removeLayer(faultsLayerRef.current);
      faultsLayerRef.current = null;
    }

    if (showFaults && verifiedFaults) {
      faultsLayerRef.current = L.geoJSON(verifiedFaults as unknown as GeoJSON.GeoJsonObject, {
        style: {
          color: '#F43F5E',
          weight: 2,
          opacity: 0.78,
          dashArray: '6 4',
        },
        onEachFeature: (feature, layer) => {
          const name = feature?.properties?.name || feature?.properties?.FAULT_NAME;
          if (name) {
            layer.bindPopup(`<div dir="rtl">گسل: <strong>${String(name)}</strong></div>`);
          }
        },
      }).addTo(map);
    }
  }, [showFaults, verifiedFaults]);

  // Highlight ring and flyTo on external selection
  useEffect(() => {
    const map = mapInstanceRef.current;
    const ringLayer = selectionRingLayerRef.current;
    if (!map || !ringLayer) return;

    ringLayer.clearLayers();
    if (selectedEvent) {
      const style = getMagnitudeStyle(selectedEvent.magnitude);
      L.circleMarker([selectedEvent.latitude, selectedEvent.longitude], {
        radius: 26,
        color: style.color,
        weight: 2,
        fillOpacity: 0.08,
        interactive: false,
      }).addTo(ringLayer);
      map.flyTo([selectedEvent.latitude, selectedEvent.longitude], Math.max(map.getZoom(), 7), {
        duration: 0.6,
      });
    } else if (selectedStation) {
      L.circleMarker([selectedStation.latitude, selectedStation.longitude], {
        radius: 18,
        color: '#22D3EE',
        weight: 2,
        fillOpacity: 0.08,
        interactive: false,
      }).addTo(ringLayer);
      map.flyTo([selectedStation.latitude, selectedStation.longitude], Math.max(map.getZoom(), 7), {
        duration: 0.6,
      });
    }
  }, [selectedEvent?.id, selectedStation?.id]);

  const handleRegionChange = (presetKey: RegionPreset) => {
    setRegionPreset(presetKey);
    const preset = REGION_PRESETS[presetKey];
    mapInstanceRef.current?.flyTo(preset.center, preset.zoom, { duration: 0.5 });
  };

  const resetView = () => {
    setRegionPreset('all');
    mapInstanceRef.current?.setView([32.4279, 53.688], 5);
  };

  const handleFaultUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as FaultGeoJson;
      if (!parsed || !Array.isArray(parsed.features)) {
        throw new Error('فرمت GeoJSON معتبر نیست (آرایه features یافت نشد).');
      }
      setVerifiedFaults(parsed);
      setShowFaults(true);
      setFaultError(null);
      await writeCachedDataset('custom_faults_geojson', parsed);
    } catch (err) {
      setFaultError(err instanceof Error ? err.message : 'خطا در خواندن فایل GeoJSON گسل‌ها');
    }
  };

  const mapHeightClass = compact
    ? 'min-h-[380px] h-[54vh] sm:h-[460px] lg:h-[520px]'
    : 'min-h-[440px] h-[64vh] sm:h-[540px] lg:h-[640px]';

  return (
    <div className="seismic-panel rounded-2xl overflow-hidden flex flex-col">
      {/* Map Filter & Layer Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-blue-100 bg-[#F8FBFF]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#0B1B36]">
            <Compass className="w-4 h-4 text-blue-700" />
            <span>نقشه تعاملی لرزه‌ای ایران (Leaflet · OpenStreetMap)</span>
          </div>
          <span className="text-slate-300 hidden sm:inline" aria-hidden="true">·</span>

          {/* Temporal Filter */}
          <div className="flex items-center gap-1 bg-white border border-blue-100 rounded-lg p-0.5">
            {(['1h', '24h', '7d', '30d'] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => onTimeWindowChange(w)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  timeWindow === w
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-600 hover:text-blue-700'
                }`}
              >
                {w === '1h' ? '۱ ساعت' : w === '24h' ? '۲۴ ساعت' : w === '7d' ? '۷ روز' : '۳۰ روز'}
              </button>
            ))}
          </div>

          {/* Geographic Region Filter */}
          <select
            value={regionPreset}
            onChange={(e) => handleRegionChange(e.target.value as RegionPreset)}
            className="bg-white border border-blue-200 rounded-lg px-2.5 py-1 text-[11px] font-medium text-[#0B1B36] focus:outline-none focus:border-blue-600 cursor-pointer"
            aria-label="فیلتر جغرافیایی"
          >
            {(Object.keys(REGION_PRESETS) as RegionPreset[]).map((k) => (
              <option key={k} value={k}>
                ناحیه: {REGION_PRESETS[k].labelFa}
              </option>
            ))}
          </select>

          {/* Magnitude Filter */}
          <label className="flex items-center gap-1.5 text-[11px] text-slate-600 bg-white border border-blue-200 rounded-lg px-2.5 py-1">
            <span>حداقل بزرگا:</span>
            <select
              value={minMag}
              onChange={(e) => onMinMagChange(Number(e.target.value))}
              className="bg-transparent text-blue-700 font-semibold font-mono-tech focus:outline-none cursor-pointer"
            >
              <option value={0}>همه (0+)</option>
              <option value={2.5}>M ≥ 2.5</option>
              <option value={3.5}>M ≥ 3.5</option>
              <option value={4.5}>M ≥ 4.5</option>
              <option value={5.5}>M ≥ 5.5</option>
            </select>
          </label>
        </div>

        {/* Layer & Basemap Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={tileMode}
            onChange={(e) => setTileMode(e.target.value as TileLayerMode)}
            className="bg-white border border-blue-200 rounded-lg px-2.5 py-1 text-[11px] font-medium text-[#0B1B36] focus:outline-none focus:border-blue-600 cursor-pointer"
            aria-label="لایه پایه نقشه"
          >
            {(Object.keys(TILE_LAYERS) as TileLayerMode[]).map((mode) => (
              <option key={mode} value={mode}>
                {TILE_LAYERS[mode].labelFa}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowEvents((v) => !v)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
              showEvents
                ? 'border-amber-300 bg-amber-50 text-amber-800'
                : 'border-slate-200 bg-white text-slate-500'
            }`}
          >
            زلزله‌ها ({filteredEvents.length})
          </button>

          <button
            type="button"
            onClick={() => setShowStations((v) => !v)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
              showStations
                ? 'border-sky-300 bg-sky-50 text-sky-800'
                : 'border-slate-200 bg-white text-slate-500'
            }`}
          >
            ایستگاه‌ها ({filteredStations.length})
          </button>

          <button
            type="button"
            onClick={() => setShowDensity((v) => !v)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
              showDensity
                ? 'border-blue-400 bg-blue-50 text-blue-800'
                : 'border-slate-200 bg-white text-slate-500'
            }`}
          >
            چگالی لرزه‌ای
          </button>

          <button
            type="button"
            onClick={() => setShowFaults((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
              showFaults
                ? 'border-teal-300 bg-teal-50 text-teal-800'
                : 'border-slate-200 bg-white text-slate-500'
            }`}
          >
            <Layers className="w-3 h-3" />
            <span>گسل‌های فعال</span>
          </button>

          <button
            type="button"
            onClick={resetView}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] border border-blue-200 bg-white text-slate-600 hover:text-blue-700 hover:bg-blue-50 cursor-pointer"
            title="بازنشانی نمای ایران"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Fault GIS Notice */}
      {showFaults && !verifiedFaults && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              داده GIS تأییدشده گسل‌های فعال ایران متصل نشده است. برای پرهیز از ترسیم غیردقیق، فایل GeoJSON معتبر گسل‌ها را بارگذاری کنید.
            </span>
          </div>
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-amber-300 bg-white text-amber-800 hover:bg-amber-100 cursor-pointer text-[11px] font-semibold">
            <Upload className="w-3.5 h-3.5" />
            <span>بارگذاری GeoJSON گسل‌ها</span>
            <input type="file" accept=".json,.geojson" onChange={handleFaultUpload} className="hidden" />
          </label>
        </div>
      )}
      {faultError && (
        <div className="px-4 py-1.5 bg-red-50 border-b border-red-200 text-xs text-red-700">
          {faultError}
        </div>
      )}

      {/* Leaflet Map Viewport + Side Inspection Drawer */}
      <div className="relative grid grid-cols-1 xl:grid-cols-12">
        <div
          className={`relative ${selectedEvent || selectedStation ? 'xl:col-span-8' : 'xl:col-span-12'} ${mapHeightClass} w-full bg-[#E8F1FC] overflow-hidden`}
        >
          <div ref={mapContainerRef} className="w-full h-full z-0" />

          {/* Graceful Tile Load Failure Notice */}
          {tileLoadError && (
            <div className="absolute top-3 left-3 right-3 sm:right-auto sm:max-w-md z-[450] rounded-xl bg-white/95 border border-amber-300 px-3.5 py-2.5 text-xs text-amber-900 shadow-lg flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>بارگذاری کاشی‌های نقشه ({TILE_LAYERS[tileMode].labelFa}) با اختلال مواجه شد؛ مختصات و نشانگرها همچنان فعال هستند.</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTileMode((m) => (m === 'osm' ? 'topo' : 'osm'))}
                  className="px-2.5 py-1 rounded-md bg-blue-50 border border-blue-200 text-blue-700 font-semibold hover:bg-blue-100 cursor-pointer text-[11px]"
                >
                  تغییر لایه پایه
                </button>
                <button
                  type="button"
                  onClick={() => setTileRetryNonce((n) => n + 1)}
                  className="px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-700 hover:bg-slate-200 cursor-pointer text-[11px]"
                >
                  تلاش مجدد
                </button>
              </div>
            </div>
          )}

          {/* Legend Overlay */}
          <div className="pointer-events-none absolute bottom-3 right-3 z-[400] bg-white/95 border border-blue-100 rounded-xl px-3.5 py-2 text-[11px] text-slate-700 shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="text-red-600 font-bold leading-none">★</span>
                <span>M ≥ 6.0</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rotate-45 bg-orange-600 inline-block" />
                <span>M 5.0–5.9</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-600 inline-block" />
                <span>M 4.0–4.9</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-sky-600 inline-block" />
                <span>M &lt; 4.0</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-b-[9px] border-b-teal-600 inline-block" />
                <span>ایستگاه لرزه‌نگاری</span>
              </span>
            </div>
          </div>
        </div>

        {/* Selected Event or Station Detail Panel */}
        {(selectedEvent || selectedStation) && (
          <aside className="xl:col-span-4 border-t xl:border-t-0 xl:border-r border-blue-100 bg-white p-5 flex flex-col justify-between gap-4">
            {selectedEvent && (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span>رخداد لرزه‌ای</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tech text-blue-700">{selectedEvent.id}</span>
                    </div>
                    <h3 className="text-base font-bold text-[#0B1B36] mt-1 leading-snug">
                      {selectedEvent.place}
                    </h3>
                    {selectedEvent.provinceFa && (
                      <p className="text-xs text-sky-700 font-medium mt-0.5">{selectedEvent.provinceFa}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectEvent(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                    aria-label="بستن جزئیات"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-blue-50">
                  <div>
                    <span className="text-[11px] text-slate-500 block">بزرگا (Magnitude)</span>
                    <span className={`font-mono-tech text-2xl font-bold ${getMagnitudeStyle(selectedEvent.magnitude).textClass}`}>
                      {selectedEvent.magnitude.toFixed(1)}
                    </span>
                    <span className="text-[11px] text-slate-500 mr-1.5 font-mono-tech uppercase">
                      {selectedEvent.magnitudeType}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">عمق کانونی</span>
                    <span className="font-mono-tech text-2xl font-bold text-blue-700">
                      {selectedEvent.depthKm}
                    </span>
                    <span className="text-xs text-slate-500 mr-1">km</span>
                  </div>
                </div>

                <dl className="space-y-2 text-xs border-t border-blue-50 pt-3">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">مختصات جغرافیایی:</dt>
                    <dd className="font-mono-tech font-medium text-[#0B1B36]">
                      {selectedEvent.latitude.toFixed(4)}°N, {selectedEvent.longitude.toFixed(4)}°E
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">زمان وقوع (تهران):</dt>
                    <dd className="font-medium text-[#0B1B36]">{formatPersianDateTime(selectedEvent.originTime)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">زمان UTC:</dt>
                    <dd className="font-mono-tech text-slate-600">{formatUtcTime(selectedEvent.originTime)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">منبع داده و شبکه:</dt>
                    <dd className="text-sky-700 font-medium">
                      {selectedEvent.sourceName} ({selectedEvent.network})
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">وضعیت بازبینی:</dt>
                    <dd className="font-mono-tech text-slate-700">{selectedEvent.status}</dd>
                  </div>
                </dl>

                <div className="border-t border-blue-50 pt-3">
                  <h4 className="text-xs font-bold text-[#0B1B36] mb-2">
                    عدم قطعیت مکانی و پارامترهای حل کانون
                  </h4>
                  <div className="grid grid-cols-2 gap-2 text-[11px] font-mono-tech">
                    <div className="bg-[#F4F8FF] rounded-xl p-2.5 border border-blue-100">
                      <span className="text-slate-500 block font-sans">خطای افقی</span>
                      <span className="text-[#0B1B36] font-semibold">
                        {selectedEvent.uncertainty.horizontalErrorKm !== null
                          ? `±${selectedEvent.uncertainty.horizontalErrorKm} km`
                          : 'گزارش نشده'}
                      </span>
                    </div>
                    <div className="bg-[#F4F8FF] rounded-xl p-2.5 border border-blue-100">
                      <span className="text-slate-500 block font-sans">خطای عمق</span>
                      <span className="text-[#0B1B36] font-semibold">
                        {selectedEvent.uncertainty.depthErrorKm !== null
                          ? `±${selectedEvent.uncertainty.depthErrorKm} km`
                          : 'گزارش نشده'}
                      </span>
                    </div>
                    <div className="bg-[#F4F8FF] rounded-xl p-2.5 border border-blue-100">
                      <span className="text-slate-500 block font-sans">شکاف آزیموتی</span>
                      <span className="text-[#0B1B36] font-semibold">
                        {selectedEvent.uncertainty.azimuthalGapDeg !== null
                          ? `${selectedEvent.uncertainty.azimuthalGapDeg}°`
                          : 'نامشخص'}
                      </span>
                    </div>
                    <div className="bg-[#F4F8FF] rounded-xl p-2.5 border border-blue-100">
                      <span className="text-slate-500 block font-sans">ایستگاه‌های ثبت‌کننده</span>
                      <span className="text-[#0B1B36] font-semibold">
                        {selectedEvent.uncertainty.stationCount !== null
                          ? `${selectedEvent.uncertainty.stationCount} ایستگاه`
                          : 'نامشخص'}
                      </span>
                    </div>
                  </div>
                </div>

                {verifiedFaults && (
                  <div className="rounded-xl bg-[#F4F8FF] border border-blue-100 px-3 py-2 text-[11px] flex items-center justify-between">
                    <span className="text-slate-600">فاصله تا نزدیک‌ترین گسل بارگذاری‌شده:</span>
                    <span className="font-mono-tech font-bold text-blue-800">
                      {computeFaultProximity([selectedEvent], verifiedFaults).minNearestDistKm ?? '—'} km
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {selectedEvent.url && (
                    <a
                      href={selectedEvent.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-sky-600 underline underline-offset-4"
                    >
                      <span>مشاهده گزارش رسمی در USGS</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {onSwitchTo3D && (
                    <button
                      type="button"
                      onClick={onSwitchTo3D}
                      className="text-xs font-semibold text-sky-700 hover:text-blue-800 cursor-pointer"
                    >
                      مشاهده کانون و امواج در نقشه ۳بعدی ←
                    </button>
                  )}
                </div>
              </div>
            )}

            {selectedStation && (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-teal-700 font-semibold">
                      <Radio className="w-3.5 h-3.5" />
                      <span>ایستگاه لرزه‌نگاری</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tech">{selectedStation.id}</span>
                    </div>
                    <h3 className="text-base font-bold text-[#0B1B36] mt-1">
                      {selectedStation.name}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectStation(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                    aria-label="بستن"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <dl className="space-y-2 text-xs border-t border-blue-50 pt-3">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">کد شبکه / ایستگاه:</dt>
                    <dd className="font-mono-tech font-semibold text-blue-700">
                      {selectedStation.network} / {selectedStation.code}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">مختصات:</dt>
                    <dd className="font-mono-tech font-medium text-[#0B1B36]">
                      {selectedStation.latitude.toFixed(4)}°N, {selectedStation.longitude.toFixed(4)}°E
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">ارتفاع:</dt>
                    <dd className="font-mono-tech font-medium text-[#0B1B36]">{selectedStation.elevationM} m</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">وضعیت عملیاتی:</dt>
                    <dd className={selectedStation.isOperational ? 'text-teal-700 font-semibold' : 'text-slate-500'}>
                      {selectedStation.operationalStatusFa}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">دسترسی داده:</dt>
                    <dd className="text-[#0B1B36] font-medium">{selectedStation.availabilityLabelFa}</dd>
                  </div>
                </dl>

                {selectedStation.channels.length > 0 && (
                  <div className="border-t border-blue-50 pt-3">
                    <span className="text-xs text-slate-500 block mb-1.5">کانال‌های ثبت‌شده:</span>
                    <div className="font-mono-tech text-[11px] text-sky-800 leading-relaxed">
                      {selectedStation.channels.slice(0, 12).join(' · ')}
                    </div>
                  </div>
                )}

                {onAnalyzeStationWaveform && selectedStation.dataAvailability === 'waveform_permitted' && (
                  <button
                    type="button"
                    onClick={() => onAnalyzeStationWaveform(selectedStation)}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 px-4 py-2.5 text-xs font-semibold text-white transition-colors cursor-pointer"
                  >
                    <MapPin className="w-4 h-4" />
                    <span>دریافت و تحلیل شکل‌موج واقعی (miniSEED)</span>
                  </button>
                )}
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
};
