import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  Clock,
  Compass,
  Flame,
  Gauge,
  GitBranch,
  Layers,
  MapPin,
  Play,
  Radio,
  Search,
  ShieldAlert,
  TrendingUp,
  Waves,
} from 'lucide-react';
import { IRAN_CITIES_DATABASE, type IranCityRecord } from '../data/iranCities';
import { IRAN_MAJOR_FAULTS } from '../data/iranFaults';
import { computeNearbyFaultsForCity, simulateFaultRuptureScenario } from '../services/faultHazardEngine';
import { fetchEventsData } from '../services/publicSeismicClient';
import { computeGutenbergRichter, radiatedEnergyJoules } from '../services/seismicAnalysisEngine';
import type {
  EarthquakeEvent,
  FaultMechanism,
  FaultRuptureScenarioSpec,
  IranMajorFault,
  SeismicStation,
} from '../types/seismic';
import { haversineKm } from '../utils/formatters';
import { type PlotlyLayout, purgePlotlyChart, renderPlotlyChart } from '../utils/plotlyLoader';
import { ReportExportButtons } from './ReportExportButtons';
import type { StructuredReportSpec } from '../services/reportExportEngine';

interface CityHazardDashboardProps {
  stations: SeismicStation[];
  onFocusCityOnMap: (city: IranCityRecord, mode?: '2d' | '3d') => void;
  onFocusStationOnMap: (station: SeismicStation, mode?: '2d' | '3d') => void;
  onAnalyzeWaveform: (station: SeismicStation) => void;
  onSimulateFaultOnMap3D?: (spec: FaultRuptureScenarioSpec) => void;
}

type AnalysisPeriod = '30d' | '365d' | '5y' | '10y';

const PERIOD_LABELS: Record<AnalysisPeriod, { labelFa: string; days: number }> = {
  '30d': { labelFa: '۳۰ روز اخیر', days: 30 },
  '365d': { labelFa: '۱ سال گذشته (Annual)', days: 365 },
  '5y': { labelFa: '۵ سال گذشته', days: 1825 },
  '10y': { labelFa: '۱۰ سال گذشته (Long-term)', days: 3650 },
};

const MECHANISM_BADGE_CLASS: Record<FaultMechanism, string> = {
  reverse: 'bg-rose-50 text-rose-800 border-rose-200',
  strike_slip: 'bg-amber-50 text-amber-800 border-amber-200',
  oblique: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  subduction: 'bg-teal-50 text-teal-800 border-teal-200',
};

function defaultScenarioMagForFault(fault: IranMajorFault): number {
  return Number(Math.min(fault.maxExpectedMag, Math.max(5.8, fault.maxExpectedMag - 0.5)).toFixed(1));
}

function mmiSeverityClass(mmi: number): string {
  if (mmi >= 8.0) return 'text-rose-700';
  if (mmi >= 6.5) return 'text-amber-700';
  if (mmi >= 5.0) return 'text-blue-700';
  return 'text-teal-700';
}

export const CityHazardDashboard: React.FC<CityHazardDashboardProps> = ({
  stations,
  onFocusCityOnMap,
  onFocusStationOnMap,
  onAnalyzeWaveform,
  onSimulateFaultOnMap3D,
}) => {
  const [search, setSearch] = useState('');
  const [selectedCity, setSelectedCity] = useState<IranCityRecord>(IRAN_CITIES_DATABASE[0]); // Default Tehran
  const [analysisPeriod, setAnalysisPeriod] = useState<AnalysisPeriod>('365d');
  const [radiusKm, setRadiusKm] = useState(120);

  const [cityEvents, setCityEvents] = useState<EarthquakeEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [eventError, setEventError] = useState<string | null>(null);

  const [selectedFaultId, setSelectedFaultId] = useState<string>('ntf');
  const [scenarioMag, setScenarioMag] = useState<number>(6.8);
  const [scenarioDepthKm, setScenarioDepthKm] = useState<number>(12);

  const magChartRef = useRef<HTMLDivElement | null>(null);
  const depthChartRef = useRef<HTMLDivElement | null>(null);

  const filteredCities = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return IRAN_CITIES_DATABASE;
    return IRAN_CITIES_DATABASE.filter(
      (c) =>
        c.nameFa.toLowerCase().includes(q) ||
        c.nameEn.toLowerCase().includes(q) ||
        c.provinceFa.toLowerCase().includes(q) ||
        c.countyFa.toLowerCase().includes(q)
    );
  }, [search]);

  // All faults ranked by distance to selectedCity, plus <= 280 km nearby subset
  const allRankedFaults = useMemo(
    () => computeNearbyFaultsForCity(selectedCity, 3000),
    [selectedCity]
  );

  const nearbyFaults = useMemo(
    () => allRankedFaults.filter((f) => f.surfaceDistanceKm <= 280),
    [allRankedFaults]
  );

  // Auto-select closest major active fault whenever the user switches city
  useEffect(() => {
    const closest = allRankedFaults[0]?.fault;
    if (!closest) return;
    setSelectedFaultId(closest.id);
    setScenarioMag(defaultScenarioMagForFault(closest));
    setScenarioDepthKm(Math.min(20, Math.max(8, Math.round(closest.seismogenicDepthKm * 0.65))));
  }, [allRankedFaults]);

  const activeFault = useMemo(
    () => IRAN_MAJOR_FAULTS.find((f) => f.id === selectedFaultId) || allRankedFaults[0]?.fault || IRAN_MAJOR_FAULTS[0],
    [selectedFaultId, allRankedFaults]
  );

  const handleSelectFaultForScenario = (fault: IranMajorFault) => {
    setSelectedFaultId(fault.id);
    setScenarioMag(defaultScenarioMagForFault(fault));
    setScenarioDepthKm(Math.min(24, Math.max(8, Math.round(fault.seismogenicDepthKm * 0.65))));
  };

  const faultScenario = useMemo(
    () =>
      simulateFaultRuptureScenario({
        fault: activeFault,
        scenarioMagnitude: scenarioMag,
        focalDepthKm: scenarioDepthKm,
        targetCity: selectedCity,
      }),
    [activeFault, scenarioMag, scenarioDepthKm, selectedCity]
  );

  // Fetch earthquakes around selected city for chosen period
  useEffect(() => {
    let cancelled = false;
    setLoadingEvents(true);
    setEventError(null);

    const days = PERIOD_LABELS[analysisPeriod].days;
    // Quantize to hour boundary so identical city/period queries hit RAM & IndexedDB cache instantaneously
    const endMs = Math.floor(Date.now() / 3_600_000) * 3_600_000 + 3_600_000;
    const endIso = new Date(endMs).toISOString();
    const startIso = new Date(endMs - days * 86_400_000).toISOString();
    // BBox roughly corresponding to radiusKm around city (~1 deg lat ~ 111 km)
    const latDelta = Number((radiusKm / 111).toFixed(3));
    const lonDelta = Number((radiusKm / (111 * Math.cos((selectedCity.lat * Math.PI) / 180))).toFixed(3));
    const bbox = {
      minLat: Number((selectedCity.lat - latDelta).toFixed(3)),
      maxLat: Number((selectedCity.lat + latDelta).toFixed(3)),
      minLon: Number((selectedCity.lon - lonDelta).toFixed(3)),
      maxLon: Number((selectedCity.lon + lonDelta).toFixed(3)),
    };

    fetchEventsData({
      startIso,
      endIso,
      bbox,
      forceRefresh: false,
    })
      .then((res) => {
        if (cancelled) return;
        setCityEvents(res.events);
        if (res.error) setEventError(res.error);
      })
      .catch((err) => {
        if (cancelled) return;
        setEventError(err instanceof Error ? err.message : 'خطا در دریافت رخدادهای منطقه');
      })
      .finally(() => {
        if (!cancelled) setLoadingEvents(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCity, analysisPeriod, radiusKm]);

  // Nearby Stations sorted by distance
  const nearbyStations = useMemo(() => {
    return stations
      .map((st) => ({
        ...st,
        distKm: haversineKm(selectedCity.lat, selectedCity.lon, st.latitude, st.longitude),
      }))
      .sort((a, b) => a.distKm - b.distKm)
      .slice(0, 12);
  }, [stations, selectedCity]);

  // Computed metrics for selected city
  const cityMetrics = useMemo(() => {
    const events = cityEvents;
    const mags = events.map((e) => e.magnitude).sort((a, b) => a - b);
    const depths = events.map((e) => e.depthKm).sort((a, b) => a - b);
    let energySum = 0;
    for (const m of mags) energySum += radiatedEnergyJoules(m);
    const maxMag = mags.length > 0 ? mags[mags.length - 1] : null;
    const meanMag = mags.length > 0 ? mags.reduce((s, v) => s + v, 0) / mags.length : null;
    const meanDepth = depths.length > 0 ? depths.reduce((s, v) => s + v, 0) / depths.length : null;
    const grFit = computeGutenbergRichter(events, 0.2);

    return {
      totalCount: events.length,
      maxMagnitude: maxMag,
      meanMagnitude: meanMag !== null ? Number(meanMag.toFixed(2)) : null,
      meanDepthKm: meanDepth !== null ? Number(meanDepth.toFixed(1)) : null,
      energyLog10J: energySum > 0 ? Number(Math.log10(energySum).toFixed(2)) : null,
      grFit,
    };
  }, [cityEvents]);

  // Plotly Charts for City Hazard
  useEffect(() => {
    const baseLayout: PlotlyLayout = {
      paper_bgcolor: 'rgba(255,255,255,0)',
      plot_bgcolor: '#F8FBFF',
      font: { family: 'JetBrains Mono, Vazirmatn, sans-serif', color: '#1E3A5F', size: 11 },
      margin: { t: 32, r: 20, b: 36, l: 48 },
      xaxis: { gridcolor: 'rgba(29,78,216,0.08)' },
      yaxis: { gridcolor: 'rgba(29,78,216,0.08)' },
    };

    if (magChartRef.current && cityEvents.length > 0) {
      const mags = cityEvents.map((e) => e.magnitude);
      void renderPlotlyChart(
        magChartRef.current,
        [
          {
            x: mags,
            type: 'histogram',
            marker: { color: '#0284C7' },
            xbins: { size: 0.3 },
          },
        ],
        {
          ...baseLayout,
          title: { text: 'توزیع فراوانی بزرگاهای منطقه (Magnitude Distribution)', font: { size: 12, color: '#0B1B36' } },
          xaxis: { ...baseLayout.xaxis, title: { text: 'Magnitude (M)' } },
          yaxis: { ...baseLayout.yaxis, title: { text: 'تعداد' } },
        }
      );
    } else {
      purgePlotlyChart(magChartRef.current);
    }

    if (depthChartRef.current && cityEvents.length > 0) {
      const depths = cityEvents.map((e) => e.depthKm);
      void renderPlotlyChart(
        depthChartRef.current,
        [
          {
            x: depths,
            type: 'histogram',
            marker: { color: '#D97706' },
            xbins: { size: 10 },
          },
        ],
        {
          ...baseLayout,
          title: { text: 'توزیع ژرفای کانونی رخدادها (Depth Distribution)', font: { size: 12, color: '#0B1B36' } },
          xaxis: { ...baseLayout.xaxis, title: { text: 'Depth (km)' } },
          yaxis: { ...baseLayout.yaxis, title: { text: 'تعداد' } },
        }
      );
    } else {
      purgePlotlyChart(depthChartRef.current);
    }

    return () => {
      purgePlotlyChart(magChartRef.current);
      purgePlotlyChart(depthChartRef.current);
    };
  }, [cityEvents]);

  const maxSliderMag = Number(Math.max(7.6, activeFault.maxExpectedMag).toFixed(1));
  const primaryImpact = faultScenario.primaryCityImpact;

  return (
    <div className="space-y-6 animate-view-enter">
      {/* City Selector Header & Autocomplete Search */}
      <div className="seismic-panel rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#0B1B36] flex items-center gap-2">
              <Building2 className="w-5 h-5 text-blue-700" />
              <span>سامانه جامع ارزیابی خطر لرزه‌ای و پایش شهری ایران (ملی)</span>
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              انتخاب هر یک از شهرها و شهرستان‌های ایران برای بررسی سوابق لرزه‌ای، ایستگاه‌های نزدیک، گسل‌های فعال و شبیه‌سازی سناریوی گسیختگی
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onFocusCityOnMap(selectedCity, '2d')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F4F8FF] border border-blue-200 text-xs font-semibold text-blue-800 hover:bg-blue-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>نمایش در نقشه ۲بعدی</span>
            </button>
            <button
              type="button"
              onClick={() => onFocusCityOnMap(selectedCity, '3d')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 cursor-pointer shadow-xs whitespace-nowrap shrink-0"
            >
              <Radio className="w-3.5 h-3.5" />
              <span>نمایش در نقشه ۳بعدی و امواج</span>
            </button>
            <ReportExportButtons
              disabled={loadingEvents}
              buildSpec={(): StructuredReportSpec => ({
                filenameBase: `seismo-iran-city-${selectedCity.id}`,
                titleFa: `گزارش جامع خطر لرزه‌ای و شبیه‌سازی گسل — شهر ${selectedCity.nameFa}`,
                subtitleFa:
                  'لرزه‌نگار ایران (SEISMO IRAN) · انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)',
                metaLines: [
                  `شهر و استان: ${selectedCity.nameFa} (${selectedCity.nameEn}) · استان ${selectedCity.provinceFa} · شهرستان ${selectedCity.countyFa} · مختصات: ${selectedCity.lat}°N, ${selectedCity.lon}°E`,
                  `بازه آماری: ${PERIOD_LABELS[analysisPeriod].labelFa} · شعاع پایش: ${radiusKm} km · گسل سناریو: ${activeFault.nameFa} (Mw ${scenarioMag.toFixed(1)}, عمق ${scenarioDepthKm} km)`,
                ],
                kpis: [
                  {
                    label: `رخدادهای شعاع ${radiusKm}km`,
                    value: String(cityMetrics.totalCount),
                    sub: PERIOD_LABELS[analysisPeriod].labelFa,
                    tone: 'navy',
                  },
                  {
                    label: 'بزرگ‌ترین رخداد ثبت‌شده',
                    value:
                      cityMetrics.maxMagnitude !== null
                        ? `M ${cityMetrics.maxMagnitude.toFixed(1)}`
                        : '—',
                    sub: `پارامتر b: ${cityMetrics.grFit.bValue ?? 'ناکافی'}`,
                    tone: 'amber',
                  },
                  {
                    label: 'گسل نزدیک / فاصله R_JB',
                    value: primaryImpact ? `${primaryImpact.surfaceDistanceKm} km` : '—',
                    sub: activeFault.nameFa,
                    tone: 'blue',
                  },
                  {
                    label: 'PGA و شدت MMI سناریو',
                    value: primaryImpact
                      ? `${primaryImpact.pgaG.toFixed(3)} g (${primaryImpact.mmiRoman})`
                      : '—',
                    sub: primaryImpact ? `PGV ${primaryImpact.pgvCmPerSec} cm/s` : undefined,
                    tone: 'rose',
                  },
                  {
                    label: 'فرصت هشدار پیش از موج S',
                    value: primaryImpact
                      ? primaryImpact.warningLeadSec > 0
                        ? `+${primaryImpact.warningLeadSec.toFixed(1)} s`
                        : 'منطقه کور'
                      : '—',
                    sub: primaryImpact
                      ? `P: ${primaryImpact.pWaveArrivalSec.toFixed(1)}s · S: ${primaryImpact.sWaveArrivalSec.toFixed(1)}s`
                      : undefined,
                    tone: 'teal',
                  },
                ],
                sections: [
                  {
                    title: 'توضیح زمین‌ساختی و سناریوی گسیختگی گسل',
                    paragraphs: [selectedCity.hazardNoteFa],
                    bullets: [
                      `گسل مبدأ سناریو: ${activeFault.nameFa} (${activeFault.mechanismLabelFa}) · شیب ${activeFault.dipDeg}° (${activeFault.dipDirectionLabelFa}) · نرخ لغزش ${activeFault.slipRateMmYr} mm/yr · بیشینه بزرگای انتظاری Mmax ${activeFault.maxExpectedMag.toFixed(1)}.`,
                      `پارامترهای گسیختگی (Wells & Coppersmith 1994): طول گسیختگی سطحی ${faultScenario.surfaceRuptureLengthKm} km · مساحت ${faultScenario.ruptureAreaKm2} km² · لغزش میانگین ${faultScenario.meanSlipMeters} m.`,
                      `تخمین پس‌لرزه قانون اموری (M ≥ 4.0): ${faultScenario.expectedAftershocksM4_24h} رخداد در ۲۴ ساعت نخست و ${faultScenario.expectedAftershocksM4_7d} رخداد در ۷ روز نخست.`,
                    ],
                  },
                  {
                    title: `نمودار توزیع بزرگاهای پیرامون ${selectedCity.nameFa}`,
                    chartTitle: `توزیع فراوانی بزرگاهای منطقه (${selectedCity.nameFa})`,
                    chartEl: magChartRef.current,
                  },
                  {
                    title: `نمودار توزیع ژرفای کانونی پیرامون ${selectedCity.nameFa}`,
                    chartTitle: `توزیع ژرفای کانونی رخدادها (${selectedCity.nameFa})`,
                    chartEl: depthChartRef.current,
                  },
                  {
                    title: `گسل‌های اصلی پیرامون ${selectedCity.nameFa}`,
                    table: {
                      headers: ['نام گسل', 'سازوکار', 'R_JB (km)', 'شیب', 'لغزش mm/yr', 'Mmax'],
                      rtlCols: [0, 1, 3],
                      colWeights: [2, 1.2, 0.9, 1.3, 0.9, 0.8],
                      rows: (nearbyFaults.length > 0 ? nearbyFaults : allRankedFaults.slice(0, 5)).map(
                        (item) => [
                          item.fault.nameFa,
                          item.fault.mechanismLabelFa,
                          String(item.surfaceDistanceKm),
                          `${item.fault.dipDeg}° (${item.fault.dipDirectionLabelFa})`,
                          String(item.fault.slipRateMmYr),
                          item.fault.maxExpectedMag.toFixed(1),
                        ]
                      ),
                    },
                  },
                  {
                    title: `تاثیر سناریوی گسل ${activeFault.nameFa} (Mw ${scenarioMag.toFixed(1)}) بر شهرهای اطراف`,
                    table: {
                      headers: ['شهر', 'R_JB (km)', 'PGA (g)', 'PGV (cm/s)', 'MMI', 'موج P/S', 'فرصت هشدار'],
                      rtlCols: [0],
                      colWeights: [1.5, 0.9, 0.9, 1, 0.8, 1.1, 1],
                      rows: faultScenario.affectedCities.map((imp) => [
                        imp.cityNameFa,
                        String(imp.surfaceDistanceKm),
                        imp.pgaG.toFixed(3),
                        String(imp.pgvCmPerSec),
                        imp.mmiRoman,
                        `${imp.pWaveArrivalSec.toFixed(1)}s/${imp.sWaveArrivalSec.toFixed(1)}s`,
                        imp.warningLeadSec > 0 ? `+${imp.warningLeadSec.toFixed(1)}s` : 'کور',
                      ]),
                    },
                  },
                  {
                    title: `ایستگاه‌های لرزه‌نگاری نزدیک به ${selectedCity.nameFa}`,
                    table: {
                      headers: ['شناسه', 'نام ایستگاه', 'فاصله (km)', 'وضعیت'],
                      rtlCols: [1, 3],
                      colWeights: [1, 2.2, 1, 0.9],
                      rows: nearbyStations.map((st) => [
                        st.id,
                        st.name,
                        st.distKm.toFixed(1),
                        st.isOperational ? 'عملیاتی' : 'بسته',
                      ]),
                    },
                  },
                ],
                methodologyNoteFa: faultScenario.methodologyNoteFa,
                dataSourceFooterFa: 'کاتالوگ USGS · شبکه ایستگاه‌های EarthScope · بانک گسل‌های فعال ایران',
              })}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
          {/* City Autocomplete Search */}
          <div className="relative">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">انتخاب یا جستجوی شهر (Autocomplete)</label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="جستجوی نام شهر، شهرستان یا استان..."
                className="w-full rounded-xl bg-white border border-blue-200 pr-9 pl-3 py-2 text-xs text-[#0B1B36] focus:outline-none focus:border-blue-600"
              />
            </div>
            {search.trim().length > 0 && (
              <div className="absolute z-30 mt-1 w-full max-h-60 overflow-y-auto rounded-xl bg-white border border-blue-200 shadow-lg divide-y divide-blue-50">
                {filteredCities.length === 0 ? (
                  <div className="p-3 text-xs text-slate-500">شهری با این مشخصات یافت نشد.</div>
                ) : (
                  filteredCities.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setSelectedCity(c);
                        setSearch('');
                      }}
                      className="w-full text-right px-3.5 py-2 text-xs hover:bg-[#F4F8FF] flex items-center justify-between cursor-pointer"
                    >
                      <span className="font-bold text-[#0B1B36]">{c.nameFa} ({c.nameEn})</span>
                      <span className="text-sky-700 font-medium">استان {c.provinceFa}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">بازه تحلیل آماری</label>
            <div className="grid grid-cols-4 gap-1 bg-[#F4F8FF] border border-blue-100 rounded-xl p-1">
              {(['30d', '365d', '5y', '10y'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setAnalysisPeriod(p)}
                  className={`py-1.5 text-[11px] rounded-lg cursor-pointer transition-colors ${
                    analysisPeriod === p ? 'bg-blue-700 text-white font-semibold' : 'text-slate-600 hover:text-blue-700'
                  }`}
                >
                  {p === '30d' ? '۳۰ روز' : p === '365d' ? '۱ سال' : p === '5y' ? '۵ سال' : '۱۰ سال'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              شعاع تحلیل پیرامونی: <strong className="font-mono-tech tabular-nums text-blue-700">{radiusKm} km</strong>
            </label>
            <input
              type="range"
              min={40}
              max={300}
              step={20}
              value={radiusKm}
              onChange={(e) => setRadiusKm(Number(e.target.value))}
              className="w-full accent-blue-700 mt-2"
            />
          </div>
        </div>

        {/* Selected City Quick Card */}
        <div className="rounded-2xl bg-[#F8FBFF] border border-blue-100 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-lg font-extrabold text-[#0B1B36]">{selectedCity.nameFa}</span>
              <span className="font-mono-tech text-xs text-slate-500">({selectedCity.nameEn})</span>
              <span className="px-2.5 py-0.5 rounded-lg bg-blue-100 text-blue-800 text-[11px] font-semibold">
                استان {selectedCity.provinceFa} (شهرستان {selectedCity.countyFa})
              </span>
              {allRankedFaults[0] && (
                <span className="px-2.5 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold font-mono-tech tabular-nums">
                  نزدیک‌ترین گسل اصلی: {allRankedFaults[0].fault.nameFa} ({allRankedFaults[0].surfaceDistanceKm} km)
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{selectedCity.hazardNoteFa}</p>
          </div>
          <div className="font-mono-tech tabular-nums text-xs text-slate-600 space-y-0.5 text-left">
            <div>مختصات: {selectedCity.lat}°N, {selectedCity.lon}°E</div>
            <div>شعاع تحلیل: {radiusKm} کیلومتر</div>
          </div>
        </div>
      </div>

      {/* City Seismic Hazard KPI Strip */}
      <section className="seismic-panel rounded-2xl overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-blue-100">
          <div className="p-4">
            <span className="text-[11px] text-slate-500 block">رخدادهای شعاع {radiusKm}km</span>
            <span className="font-mono-tech tabular-nums text-2xl font-bold text-[#0B1B36]">
              {loadingEvents ? '...' : cityMetrics.totalCount}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">{PERIOD_LABELS[analysisPeriod].labelFa}</span>
          </div>
          <div className="p-4">
            <span className="text-[11px] text-slate-500 block">بزرگ‌ترین رخداد</span>
            <span className="font-mono-tech tabular-nums text-2xl font-bold text-amber-700">
              {cityMetrics.maxMagnitude !== null ? `M ${cityMetrics.maxMagnitude.toFixed(1)}` : '—'}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">در شعاع انتخابی</span>
          </div>
          <div className="p-4">
            <span className="text-[11px] text-slate-500 block">میانگین بزرگا</span>
            <span className="font-mono-tech tabular-nums text-xl font-bold text-blue-700">
              {cityMetrics.meanMagnitude ?? '—'}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">میانگین کاتالوگ منطقه</span>
          </div>
          <div className="p-4">
            <span className="text-[11px] text-slate-500 block">میانگین ژرفای کانونی</span>
            <span className="font-mono-tech tabular-nums text-xl font-bold text-teal-700">
              {cityMetrics.meanDepthKm !== null ? `${cityMetrics.meanDepthKm} km` : '—'}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">عمق کانونی</span>
          </div>
          <div className="p-4">
            <span className="text-[11px] text-slate-500 block">انرژی تابشی آزادشده</span>
            <span className="font-mono-tech tabular-nums text-lg font-bold text-sky-700">
              {cityMetrics.energyLog10J !== null ? `10^${cityMetrics.energyLog10J} J` : '—'}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">مجموع انرژی منطقه</span>
          </div>
          <div className="p-4">
            <span className="text-[11px] text-slate-500 block">پارامتر b (G-R)</span>
            <span className="font-mono-tech tabular-nums text-xl font-bold text-[#0B1B36]">
              {cityMetrics.grFit.bValue !== null ? cityMetrics.grFit.bValue : 'ناکافی'}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">
              {cityMetrics.grFit.sufficientForBValue ? 'برازش معتبر' : 'نمونه کم'}
            </span>
          </div>
        </div>
      </section>

      {eventError && (
        <div className="seismic-panel rounded-2xl p-4 border-amber-200 bg-amber-50/90 flex items-center gap-2.5 text-xs text-amber-950">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{eventError}</span>
        </div>
      )}

      {/* Major Active Faults Near City & Interactive Rupture Scenario Simulator */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Nearby Active Faults Information Panel */}
        <section className="xl:col-span-5 seismic-panel rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-blue-100 bg-[#F8FBFF] flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#0B1B36] flex items-center gap-2">
                <GitBranch className="w-4 h-4 text-amber-600" />
                <span>گسل‌های اصلی پیرامون {selectedCity.nameFa}</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                مرتب‌سازی بر اساس کمترین فاصله سطحی تا خط اثر گسل (R_JB · شعاع ۲۸۰ کیلومتر)
              </p>
            </div>
            <span className="font-mono-tech tabular-nums text-xs text-blue-700 font-semibold whitespace-nowrap shrink-0">
              {nearbyFaults.length} سامانه گسلی
            </span>
          </div>

          <div className="divide-y divide-blue-50 flex-1 max-h-[540px] overflow-y-auto">
            {(nearbyFaults.length > 0 ? nearbyFaults : allRankedFaults.slice(0, 4)).map((item) => {
              const { fault, surfaceDistanceKm, hypocentralDistanceKm } = item;
              const isSelected = fault.id === activeFault.id;
              return (
                <div
                  key={fault.id}
                  onClick={() => handleSelectFaultForScenario(fault)}
                  className={`p-4 cursor-pointer transition-colors space-y-2 ${
                    isSelected ? 'bg-[#F4F8FF]' : 'hover:bg-[#F8FBFF]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-[#0B1B36]">{fault.nameFa}</span>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${
                            MECHANISM_BADGE_CLASS[fault.mechanism]
                          }`}
                        >
                          {fault.mechanismLabelFa}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {fault.zoneFa} · طول {fault.lengthKm} km
                      </div>
                    </div>

                    <div className="text-left shrink-0 font-mono-tech tabular-nums">
                      <div className="text-xs font-bold text-blue-800">{surfaceDistanceKm} km</div>
                      <div className="text-[10px] text-slate-500">R_hyp {hypocentralDistanceKm} km</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-600 font-mono-tech tabular-nums">
                    <span>شیب: {fault.dipDeg}° ({fault.dipDirectionLabelFa})</span>
                    <span>·</span>
                    <span>نرخ لغزش: {fault.slipRateMmYr} mm/yr</span>
                    <span>·</span>
                    <span className="font-semibold text-rose-700">Mmax {fault.maxExpectedMag.toFixed(1)}</span>
                  </div>

                  <p className="text-[11px] text-slate-600 leading-relaxed line-clamp-2">
                    سوابق تاریخی: {fault.historicalQuakesFa}
                  </p>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span
                      className={`text-[11px] font-semibold ${
                        isSelected ? 'text-blue-700' : 'text-slate-500'
                      }`}
                    >
                      {isSelected ? 'انتخاب‌شده در شبیه‌ساز' : 'کلیک برای بارگذاری در شبیه‌ساز'}
                    </span>

                    {onSimulateFaultOnMap3D && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const mag = defaultScenarioMagForFault(fault);
                          const depth = Math.min(24, Math.max(8, Math.round(fault.seismogenicDepthKm * 0.65)));
                          onSimulateFaultOnMap3D({
                            faultId: fault.id,
                            magnitude: mag,
                            focalDepthKm: depth,
                            epicenterLat: item.closestPoint.lat,
                            epicenterLon: item.closestPoint.lon,
                            targetCityId: selectedCity.id,
                          });
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-700 text-white text-[11px] font-semibold hover:bg-blue-800 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Play className="w-3 h-3" />
                        <span>شبیه‌سازی ۳بعدی</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Interactive Deterministic Rupture Scenario Simulator for Selected City */}
        <section className="xl:col-span-7 seismic-panel rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-blue-100 bg-[#F8FBFF] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#0B1B36] flex items-center gap-2">
                <Flame className="w-4 h-4 text-rose-600" />
                <span>شبیه‌ساز سناریوی گسیختگی گسل و ارزیابی لرزش در {selectedCity.nameFa}</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                برآورد قطعی طول گسیختگی (Wells &amp; Coppersmith)، شتاب بیشینه زمین (PGA/PGV)، شدت MMI و زمان هشدار پیش از موج S
              </p>
            </div>

            {onSimulateFaultOnMap3D && (
              <button
                type="button"
                onClick={() =>
                  onSimulateFaultOnMap3D({
                    faultId: activeFault.id,
                    magnitude: scenarioMag,
                    focalDepthKm: scenarioDepthKm,
                    epicenterLat: faultScenario.ruptureEpicenter.lat,
                    epicenterLon: faultScenario.ruptureEpicenter.lon,
                    targetCityId: selectedCity.id,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer shadow-xs whitespace-nowrap shrink-0"
              >
                <Waves className="w-3.5 h-3.5" />
                <span>اجرای سناریو و موج در نقشه ۳بعدی</span>
              </button>
            )}
          </div>

          <div className="p-5 space-y-5 flex-1">
            {/* Controls Row */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-[#F8FBFF] border border-blue-100 rounded-xl p-4">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  گسل مبدأ سناریو (۱۶ سامانه اصلی)
                </label>
                <select
                  value={activeFault.id}
                  onChange={(e) => {
                    const f = IRAN_MAJOR_FAULTS.find((item) => item.id === e.target.value);
                    if (f) handleSelectFaultForScenario(f);
                  }}
                  className="w-full rounded-xl bg-white border border-blue-200 px-3 py-2 text-xs font-semibold text-[#0B1B36] focus:outline-none focus:border-blue-600"
                >
                  {allRankedFaults.map(({ fault, surfaceDistanceKm }) => (
                    <option key={fault.id} value={fault.id}>
                      {fault.nameFa} ({surfaceDistanceKm} km)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="text-slate-500 font-medium">بزرگای سناریو (Mw)</span>
                  <strong className="font-mono-tech tabular-nums text-rose-700">
                    Mw {scenarioMag.toFixed(1)}
                  </strong>
                </div>
                <input
                  type="range"
                  min={5.0}
                  max={maxSliderMag}
                  step={0.1}
                  value={Math.min(maxSliderMag, scenarioMag)}
                  onChange={(e) => setScenarioMag(Number(e.target.value))}
                  className="w-full accent-rose-600 mt-1.5"
                />
                <div className="flex justify-between text-[10px] text-slate-500 font-mono-tech tabular-nums mt-0.5">
                  <span>5.0</span>
                  <span>Mmax {activeFault.maxExpectedMag.toFixed(1)}</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="text-slate-500 font-medium">ژرفای کانونی گسیختگی</span>
                  <strong className="font-mono-tech tabular-nums text-blue-700">
                    {scenarioDepthKm} km
                  </strong>
                </div>
                <input
                  type="range"
                  min={5}
                  max={35}
                  step={1}
                  value={scenarioDepthKm}
                  onChange={(e) => setScenarioDepthKm(Number(e.target.value))}
                  className="w-full accent-blue-700 mt-1.5"
                />
                <div className="flex justify-between text-[10px] text-slate-500 font-mono-tech tabular-nums mt-0.5">
                  <span>5 km</span>
                  <span>زایشگاهی {activeFault.seismogenicDepthKm} km</span>
                </div>
              </div>
            </div>

            {/* Active Fault Technical Metadata Strip */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 px-1">
              <span className="font-bold text-[#0B1B36] flex items-center gap-1">
                <Layers className="w-3.5 h-3.5 text-blue-700" />
                {activeFault.nameFa} ({activeFault.nameEn})
              </span>
              <span>·</span>
              <span>سازوکار: {activeFault.mechanismLabelFa}</span>
              <span>·</span>
              <span className="font-mono-tech tabular-nums">طول گسل: {activeFault.lengthKm} km</span>
              <span>·</span>
              <span className="font-mono-tech tabular-nums">
                طول گسیختگی سناریو: {faultScenario.surfaceRuptureLengthKm} km
              </span>
              <span>·</span>
              <span className="font-mono-tech tabular-nums">
                لغزش میانگین: {faultScenario.meanSlipMeters} m
              </span>
            </div>

            {/* Primary City Scenario KPI Grid */}
            {primaryImpact && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-blue-100 bg-white p-3.5">
                  <span className="text-[11px] text-slate-500 flex items-center gap-1">
                    <Compass className="w-3 h-3 text-blue-600" />
                    فاصله تا گسل (R_JB)
                  </span>
                  <div className="font-mono-tech tabular-nums text-lg font-bold text-[#0B1B36] mt-1">
                    {primaryImpact.surfaceDistanceKm} km
                  </div>
                  <div className="font-mono-tech tabular-nums text-[10px] text-slate-500">
                    فاصله کانونی: {primaryImpact.hypocentralDistanceKm} km
                  </div>
                </div>

                <div className="rounded-xl border border-blue-100 bg-white p-3.5">
                  <span className="text-[11px] text-slate-500 flex items-center gap-1">
                    <Gauge className="w-3 h-3 text-rose-600" />
                    شتاب بیشینه زمین (PGA)
                  </span>
                  <div className="font-mono-tech tabular-nums text-lg font-bold text-rose-700 mt-1">
                    {primaryImpact.pgaG.toFixed(3)} g
                  </div>
                  <div className="font-mono-tech tabular-nums text-[10px] text-slate-500">
                    {(primaryImpact.pgaG * 100).toFixed(1)}% g · PGV {primaryImpact.pgvCmPerSec} cm/s
                  </div>
                </div>

                <div className="rounded-xl border border-blue-100 bg-white p-3.5">
                  <span className="text-[11px] text-slate-500 flex items-center gap-1">
                    <ShieldAlert className="w-3 h-3 text-amber-600" />
                    شدت مرکالی اصلاح‌شده (MMI)
                  </span>
                  <div className={`font-mono-tech tabular-nums text-lg font-bold mt-1 ${mmiSeverityClass(primaryImpact.mmiNumeric)}`}>
                    {primaryImpact.mmiRoman} ({primaryImpact.mmiNumeric})
                  </div>
                  <div className="text-[10px] text-slate-600 truncate" title={primaryImpact.shakingLabelFa}>
                    {primaryImpact.shakingLabelFa}
                  </div>
                </div>

                <div className="rounded-xl border border-blue-100 bg-white p-3.5">
                  <span className="text-[11px] text-slate-500 flex items-center gap-1">
                    <Waves className="w-3 h-3 text-sky-600" />
                    زمان رسیدن موج P و S
                  </span>
                  <div className="font-mono-tech tabular-nums text-sm font-bold text-[#0B1B36] mt-1">
                    P: {primaryImpact.pWaveArrivalSec.toFixed(1)}s · S: {primaryImpact.sWaveArrivalSec.toFixed(1)}s
                  </div>
                  <div className="text-[10px] text-slate-500">مدل سرعت پوسته‌ای Vp=6.0 / Vs=3.5 km/s</div>
                </div>

                <div className="rounded-xl border border-blue-100 bg-white p-3.5">
                  <span className="text-[11px] text-slate-500 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-teal-600" />
                    پنجره هشدار پیش از موج S
                  </span>
                  <div
                    className={`font-mono-tech tabular-nums text-lg font-bold mt-1 ${
                      primaryImpact.warningLeadSec > 0 ? 'text-teal-700' : 'text-rose-700'
                    }`}
                  >
                    {primaryImpact.warningLeadSec > 0 ? `+${primaryImpact.warningLeadSec.toFixed(1)} s` : 'منطقه کور (۰s)'}
                  </div>
                  <div className="text-[10px] text-slate-500">با لحاظ ۳.۵ ثانیه تاخیر پردازش EEW</div>
                </div>

                <div className="rounded-xl border border-blue-100 bg-white p-3.5">
                  <span className="text-[11px] text-slate-500 flex items-center gap-1">
                    <TrendingUp className="w-3 h-3 text-amber-600" />
                    پس‌لرزه انتظاری M≥4 (اموری)
                  </span>
                  <div className="font-mono-tech tabular-nums text-sm font-bold text-amber-700 mt-1">
                    ۲۴ ساعت: {faultScenario.expectedAftershocksM4_24h} · ۷ روز: {faultScenario.expectedAftershocksM4_7d}
                  </div>
                  <div className="font-mono-tech tabular-nums text-[10px] text-slate-500">
                    مساحت گسیختگی: {faultScenario.ruptureAreaKm2} km²
                  </div>
                </div>
              </div>
            )}

            {/* Nearby Affected Cities Table */}
            <div className="rounded-xl border border-blue-100 overflow-hidden">
              <div className="px-4 py-2.5 bg-[#F8FBFF] border-b border-blue-100 flex items-center justify-between">
                <span className="text-xs font-bold text-[#0B1B36]">
                  مقایسه تاثیر لرزش بر شهرهای پیرامون گسل {activeFault.nameFa} (تا شعاع ۲۴۰ کیلومتر)
                </span>
                <span className="font-mono-tech tabular-nums text-[11px] text-slate-500">
                  {faultScenario.affectedCities.length} شهر
                </span>
              </div>
              <div className="overflow-x-auto max-h-[220px]">
                <table className="w-full text-right text-xs">
                  <thead className="bg-white border-b border-blue-100 text-[11px] text-slate-500 sticky top-0">
                    <tr>
                      <th className="py-2 px-3 font-medium">شهر</th>
                      <th className="py-2 px-3 font-medium">R_JB</th>
                      <th className="py-2 px-3 font-medium">PGA</th>
                      <th className="py-2 px-3 font-medium">PGV</th>
                      <th className="py-2 px-3 font-medium">MMI</th>
                      <th className="py-2 px-3 font-medium">موج P / S</th>
                      <th className="py-2 px-3 font-medium">فرصت هشدار</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-50 font-mono-tech tabular-nums">
                    {faultScenario.affectedCities.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-4 text-center text-slate-500 font-sans">
                          شهری در بانک شهری در فاصله کمتر از ۲۴۰ کیلومتر از این گسل ثبت نشده است.
                        </td>
                      </tr>
                    ) : (
                      faultScenario.affectedCities.map((imp) => {
                        const isTarget = imp.cityId === selectedCity.id;
                        return (
                          <tr
                            key={imp.cityId}
                            className={isTarget ? 'bg-blue-50/80 font-semibold' : 'hover:bg-[#F8FBFF]'}
                          >
                            <td className="py-2 px-3 font-sans text-[#0B1B36] whitespace-nowrap">
                              {imp.cityNameFa}
                              {isTarget && (
                                <span className="mr-1.5 text-[10px] text-blue-700 font-semibold">(هدف)</span>
                              )}
                            </td>
                            <td className="py-2 px-3">{imp.surfaceDistanceKm} km</td>
                            <td className="py-2 px-3 text-rose-700">{imp.pgaG.toFixed(3)} g</td>
                            <td className="py-2 px-3">{imp.pgvCmPerSec} cm/s</td>
                            <td className={`py-2 px-3 font-bold ${mmiSeverityClass(imp.mmiNumeric)}`}>
                              {imp.mmiRoman}
                            </td>
                            <td className="py-2 px-3 text-slate-600">
                              {imp.pWaveArrivalSec.toFixed(1)}s / {imp.sWaveArrivalSec.toFixed(1)}s
                            </td>
                            <td className={`py-2 px-3 ${imp.warningLeadSec > 0 ? 'text-teal-700' : 'text-rose-700'}`}>
                              {imp.warningLeadSec > 0 ? `+${imp.warningLeadSec.toFixed(1)}s` : 'کور'}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed bg-[#F8FBFF] border border-blue-100 rounded-xl px-3.5 py-2.5">
              {faultScenario.methodologyNoteFa}
            </p>
          </div>
        </section>
      </div>

      {/* Charts & Nearby Stations Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <div className="seismic-panel rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#0B1B36]">توزیع آماری بزرگا و ژرفای رخدادهای پیرامون {selectedCity.nameFa}</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div ref={magChartRef} className="w-full h-[260px]" />
              <div ref={depthChartRef} className="w-full h-[260px]" />
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 seismic-panel rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-blue-100 bg-[#F8FBFF] flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#0B1B36]">ایستگاه‌های لرزه‌نگاری نزدیک به {selectedCity.nameFa}</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">مرتب‌سازی بر اساس فاصله هوایی (Haversine)</p>
            </div>
            <span className="font-mono-tech tabular-nums text-xs text-blue-700 font-semibold">{nearbyStations.length} ایستگاه</span>
          </div>

          <div className="divide-y divide-blue-50 flex-1 max-h-[350px] overflow-y-auto">
            {nearbyStations.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">ایستگاهی در این محدوده یافت نشد.</div>
            ) : (
              nearbyStations.map((st) => (
                <div key={st.id} className="p-3.5 flex items-center justify-between gap-3 hover:bg-[#F4F8FF] text-xs">
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-bold text-[#0B1B36] truncate">{st.name}</div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                      <span className="font-mono-tech font-semibold text-blue-700">{st.id}</span>
                      <span>·</span>
                      <span className="font-mono-tech tabular-nums">{st.distKm.toFixed(1)} km فاصله</span>
                      <span>·</span>
                      <span className={st.isOperational ? 'text-teal-700 font-medium' : 'text-slate-500'}>
                        {st.isOperational ? 'عملیاتی' : 'بسته'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onFocusStationOnMap(st, '3d')}
                      className="p-1.5 rounded-lg bg-[#F4F8FF] border border-blue-200 text-blue-700 hover:bg-blue-100 cursor-pointer"
                      title="نمایش روی نقشه"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                    </button>
                    {st.dataAvailability === 'waveform_permitted' && (
                      <button
                        type="button"
                        onClick={() => onAnalyzeWaveform(st)}
                        className="p-1.5 rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
                        title="تحلیل شکل‌موج"
                      >
                        <Activity className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

