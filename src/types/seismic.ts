export type SourceConnectionState =
  | 'connected'
  | 'degraded'
  | 'restricted'
  | 'disconnected'
  | 'testing';

export type DataFreshnessMode =
  | 'live'
  | 'delayed'
  | 'cached'
  | 'simulated'
  | 'unavailable';

export interface DataSourceStatus {
  id: string;
  nameFa: string;
  nameEn: string;
  category: 'national_network' | 'fdsn_station' | 'waveform' | 'event_feed' | 'registry' | 'streaming';
  endpoint: string;
  networkCode?: string;
  status: SourceConnectionState;
  statusLabelFa: string;
  httpStatus?: number | null;
  latencyMs?: number | null;
  supportedFormats: string[];
  requiresAuth: boolean;
  authConfigured: boolean;
  corsBrowserAccessible?: boolean;
  lastCheckedAt: string | null;
  lastSuccessAt: string | null;
  errorMessage: string | null;
  notesFa: string;
  recordCount?: number;
}

export interface EarthquakeEvent {
  id: string;
  magnitude: number;
  magnitudeType: string;
  latitude: number;
  longitude: number;
  depthKm: number;
  originTime: string;
  updatedTime: string | null;
  place: string;
  provinceFa: string | null;
  network: string;
  sourceId: string;
  sourceName: string;
  status: string;
  url: string | null;
  felt: number | null;
  cdi: number | null;
  mmi: number | null;
  tsunami: number;
  uncertainty: {
    horizontalErrorKm: number | null;
    depthErrorKm: number | null;
    magError: number | null;
    rmsSec: number | null;
    azimuthalGapDeg: number | null;
    stationCount: number | null;
  };
}

export interface StationChannelMetadata {
  location: string;
  channel: string;
  azimuthDeg: number | null;
  dipDeg: number | null;
  sampleRateHz: number | null;
  sensorDescription: string;
  scale: number | null;
  scaleUnits: string;
  startTime: string | null;
  endTime: string | null;
}

export interface SeismicStation {
  id: string;
  network: string;
  code: string;
  name: string;
  latitude: number;
  longitude: number;
  elevationM: number;
  startTime: string | null;
  endTime: string | null;
  isOperational: boolean | null;
  operationalStatusFa: string;
  channels: string[];
  instrumentation?: StationChannelMetadata[];
  dataAvailability: 'waveform_permitted' | 'metadata_only' | 'restricted' | 'unknown';
  availabilityLabelFa: string;
  sourceId: string;
  lastConnectedAt: string | null;
  connectionStatus: SourceConnectionState;
}

export interface WaveformAnalysisResult {
  network: string;
  station: string;
  location: string;
  channel: string;
  startTime: string;
  endTime: string;
  sampleRateHz: number;
  sampleCount: number;
  encoding: string;
  sourceUrl: string;
  isRealObservation: boolean;
  timestamps: string[];
  samples: number[];
  staLta: number[];
  pWavePickIndex: number | null;
  pWavePickTime: string | null;
  maxStaLta: number;
  peakAmplitude: number;
  rmsAmplitude: number;
  dominantFrequencyHz: number | null;
  spectrumFrequencies: number[];
  spectrumMagnitudes: number[];
  notesFa: string;
}

export interface EEWStageInfo {
  id: string;
  titleFa: string;
  descriptionFa: string;
  status: 'ready' | 'standby' | 'requires_stream';
}

export interface EEWEngineState {
  mode: 'experimental_disconnected' | 'operational' | 'standby';
  modeLabelFa: string;
  reasonFa: string;
  continuousStreamConnected: boolean;
  authorizedStationsCount: number;
  minimumStationsRequired: number;
  parameters: {
    staWindowSec: number;
    ltaWindowSec: number;
    triggerThreshold: number;
    detriggerThreshold: number;
    assumedVpKmPerSec: number;
    assumedVsKmPerSec: number;
    mlIntegrationReady: boolean;
  };
  stages: EEWStageInfo[];
  scientificDisclaimerFa: string;
  lastEvaluatedAt: string;
}

export interface DashboardSummary {
  earthquakesLast24hIran: number | null;
  earthquakesLast24hGlobalCount: number | null;
  largestEarthquake: EarthquakeEvent | null;
  latestEarthquake?: EarthquakeEvent | null;
  discoveredStationsCount: number | null;
  operationalStationsCount: number | null;
  accessibleSourcesCount: number;
  totalSourcesCount: number;
  lastSuccessfulUpdate: string | null;
  freshnessMode?: DataFreshnessMode;
  sources: DataSourceStatus[];
}

export type WaveActivityLevel = 'quiet' | 'elevated' | 'triggered' | 'no_data' | 'metadata_only' | 'probing';

export interface StationWaveStatus {
  stationId: string;
  level: WaveActivityLevel;
  levelLabelFa: string;
  maxStaLta: number | null;
  rmsAmplitude: number | null;
  peakAmplitude: number | null;
  dominantFrequencyHz: number | null;
  sampleRateHz: number | null;
  pWavePickTime: string | null;
  checkedAt: string;
  previewSamples?: number[];
  errorMessage?: string | null;
}

export interface FaultGeoJson {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    properties?: Record<string, unknown>;
    geometry: {
      type: string;
      coordinates: unknown;
    };
  }>;
}

export interface CacheEntrySummary {
  key: string;
  cachedAt: string;
  expiresAt: string | null;
  isExpired: boolean;
  sizeBytes: number;
}

export interface NotificationHistoryRecord {
  id: string;
  kind: 'catalogue_event' | 'eew_simulation' | 'eew_live';
  isSimulation: boolean;
  titleFa: string;
  messageFa: string;
  provinceFa: string;
  magnitude: number | null;
  createdAt: string;
  deliveredViaBrowser: boolean;
}

export interface AnalysisRegionBBox {
  id: string;
  nameFa: string;
  nameEn: string;
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
  faultSystemFa?: string;
}

export interface GutenbergRichterBin {
  magnitude: number;
  incrementalCount: number;
  cumulativeCount: number;
  fittedCumulativeCount: number | null;
}

export interface GutenbergRichterFit {
  sufficientForBValue: boolean;
  completenessMagMc: number | null;
  eventsAboveMcCount: number;
  minimumRequiredCount: number;
  bValue: number | null;
  bStdErrorShiBolt: number | null;
  aValue: number | null;
  meanMagAboveMc: number | null;
  binWidth: number;
  bins: GutenbergRichterBin[];
  statusReasonFa: string;
}

export interface DepthBandCount {
  bandId: 'shallow' | 'crustal' | 'intermediate' | 'deep';
  labelFa: string;
  rangeLabel: string;
  count: number;
  sharePct: number;
}

export interface TemporalBucket {
  dateLabel: string;
  count: number;
  maxMag: number | null;
  energyLog10J: number | null;
}

export interface SpatialGridCell {
  latCenter: number;
  lonCenter: number;
  count: number;
  maxMag: number;
  energyLog10J: number;
}

export interface RegionalActivitySummary {
  regionId: string;
  nameFa: string;
  nameEn: string;
  provincesFa: string[];
  faultSystemFa: string;
  eventCount: number;
  eventsM35Count: number;
  eventsM45Count: number;
  maxMagnitude: number | null;
  meanDepthKm: number | null;
  releasedEnergyLog10J: number | null;
  dailyRate: number;
  stationsTotal: number;
  stationsOperational: number;
}

export interface FaultProximitySummary {
  faultDatasetLoaded: boolean;
  faultFeatureCount: number;
  analyzedEventsCount: number;
  within10KmCount: number;
  within25KmCount: number;
  within50KmCount: number;
  meanNearestDistKm: number | null;
  minNearestDistKm: number | null;
}

export interface HistoricalComparisonSummary {
  baselineDays: number;
  baselineEventCount: number;
  baselineDailyRate: number;
  activeDailyRate: number;
  rateRatio: number | null;
  baselineMaxMag: number | null;
  activeMaxMag: number | null;
  baselineLoaded: boolean;
  errorMessage: string | null;
}

export interface SeismicAnalysisReport {
  generatedAt: string;
  dataSourceNameFa: string;
  region: AnalysisRegionBBox;
  startIso: string;
  endIso: string;
  durationDays: number;
  totalEvents: number;
  minMagnitude: number | null;
  maxMagnitude: number | null;
  meanMagnitude: number | null;
  medianMagnitude: number | null;
  totalRadiatedEnergyLog10J: number | null;
  meanDepthKm: number | null;
  medianDepthKm: number | null;
  depthBands: DepthBandCount[];
  gutenbergRichter: GutenbergRichterFit;
  temporalBuckets: TemporalBucket[];
  spatialCells: SpatialGridCell[];
  regionalComparisons: RegionalActivitySummary[];
  faultProximity: FaultProximitySummary;
  historicalComparison: HistoricalComparisonSummary | null;
}

export interface ProvinceStatisticalSummary {
  provinceFa: string;
  totalEvents: number;
  m25PlusCount: number;
  m35PlusCount: number;
  m45PlusCount: number;
  maxMagnitude: number | null;
  meanMagnitude: number | null;
  meanDepthKm: number | null;
  shallowSharePct: number;
  releasedEnergyLog10J: number | null;
  dailyRate: number;
  baselineDailyRate: number | null;
  rateChangeRatio: number | null;
  latestEventTime: string | null;
}

export interface ProvinceTemporalSeries {
  provinceFa: string;
  counts: number[];
}

export interface ProvinceComparisonReport {
  generatedAt: string;
  dataSourceNameFa: string;
  startIso: string;
  endIso: string;
  durationDays: number;
  totalIranEvents: number;
  activeProvincesCount: number;
  topProvinceByCount: string | null;
  topProvinceByEnergy: string | null;
  nationalDailyRate: number;
  baselineDailyRate: number | null;
  provinces: ProvinceStatisticalSummary[];
  bucketLabels: string[];
  temporalSeriesByProvince: ProvinceTemporalSeries[];
}

export interface ProvinceAnalyticalInsights {
  headlineSummaryFa: string;
  topActivityFindingFa: string;
  energyAndMagnitudeFindingFa: string;
  rateAnomalyFindingFa: string;
  depthRegimeFindingFa: string;
  elevatedProvinces: Array<{ provinceFa: string; ratio: number; totalEvents: number }>;
  methodologyNoteFa: string;
}

export interface RegionalForecast {
  regionId: string;
  nameFa: string;
  nameEn: string;
  provincesFa: string[];
  centerLat: number;
  centerLon: number;
  events30dCount: number;
  events7dCount: number;
  events24hCount: number;
  maxMagnitude30d: number | null;
  meanDepthKm: number | null;
  releasedEnergyLog10J: number | null;
  rateAcceleration: number;
  aftershockOmoriBoost: number;
  tectonicBaselineScore: number;
  stationsTotal: number;
  stationsOperational: number;
  probedWaveMaxStaLta: number | null;
  prob7dM35: number;
  prob7dM45: number;
  prob30dM45: number;
  prob30dM55: number;
  combinedHazardIndex: number;
  hazardLevel: 'low' | 'moderate' | 'elevated' | 'high';
  hazardLabelFa: string;
  driversFa: string[];
  recentEvents: EarthquakeEvent[];
}

export interface OmoriMainshockSpec {
  id: string;
  isHypothetical: boolean;
  place: string;
  provinceFa: string | null;
  magnitude: number;
  depthKm: number;
  latitude: number;
  longitude: number;
  originTime: string;
}

export interface OmoriParameters {
  K: number;
  c: number;
  p: number;
  bValue: number;
  aRJ: number;
  completenessMag: number;
  calibrationMode: 'mle_observed' | 'reasenberg_jones_prior' | 'manual';
  calibrationNoteFa: string;
  logLikelihood: number | null;
}

export interface OmoriAftershockRecord {
  event: EarthquakeEvent;
  distanceKm: number;
  elapsedDays: number;
  elapsedHours: number;
}

export interface OmoriRateBin {
  tStartDays: number;
  tEndDays: number;
  tMidDays: number;
  observedCount: number;
  observedRatePerDay: number;
  modeledRatePerDay: number;
  rateLower95: number;
  rateUpper95: number;
}

export interface OmoriCumulativePoint {
  daysSinceMainshock: number;
  observedCumulative: number | null;
  modeledCumulative: number;
}

export interface OmoriMagnitudeProbabilityRow {
  targetMag: number;
  labelFa: string;
  expectedCount24h: number;
  prob24hPct: number;
  expectedCount7d: number;
  prob7dPct: number;
  expectedCount30d: number;
  prob30dPct: number;
  expectedCount90d: number;
  prob90dPct: number;
}

export interface OmoriAnalysisReport {
  mainshock: OmoriMainshockSpec;
  radiusKm: number;
  targetCutOffMag: number;
  elapsedDaysNow: number;
  observationWindowDays: number;
  observedAftershocksCount: number;
  observedAftershocksAboveTargetCount: number;
  observedMaxAftershockMag: number | null;
  bathExpectedMaxAftershockMag: number;
  backgroundEventCountBefore: number;
  backgroundDailyRateBefore: number;
  currentModeledRatePerDay: number;
  rateAt24hPerDay: number;
  rateAt7dPerDay: number;
  rateAt30dPerDay: number;
  rateElevationRatioNow: number | null;
  parameters: OmoriParameters;
  aftershocks: OmoriAftershockRecord[];
  rateBins: OmoriRateBin[];
  cumulativeSeries: OmoriCumulativePoint[];
  probabilityMatrix: OmoriMagnitudeProbabilityRow[];
}

export type AlarmSoundProfile = 'eew_siren' | 'pulse_beacon' | 'voice_plus_siren';

export type AudioEngineState = 'ready' | 'needs_unlock' | 'unsupported';

export interface RealTimeAlarmConfig {
  enabled: boolean;
  thresholdMag: number;
  pollIntervalSec: 15 | 30 | 60;
  soundProfile: AlarmSoundProfile;
  volume: number;
  loopUntilAcknowledged: boolean;
  browserNotification: boolean;
  provinceFilter: string;
}

export interface ActiveSeismicAlarm {
  id: string;
  event: EarthquakeEvent;
  triggeredAt: string;
  isTestSimulation: boolean;
  soundPlaying: boolean;
  thresholdMag: number;
  sourceChannel: 'live_feed' | 'websocket' | 'manual_test';
}

export type FaultMechanism = 'reverse' | 'strike_slip' | 'oblique' | 'subduction';

export interface IranMajorFault {
  id: string;
  nameFa: string;
  nameEn: string;
  zoneFa: string;
  mechanism: FaultMechanism;
  mechanismLabelFa: string;
  lengthKm: number;
  dipDeg: number;
  dipDirectionLabelFa: string;
  /** Direction vector in degrees clockwise from North for 3D dipping plane projection */
  dipAzimuthDeg: number;
  seismogenicDepthKm: number;
  slipRateMmYr: number;
  maxExpectedMag: number;
  historicalQuakesFa: string;
  notesFa: string;
  /** Polyline vertices as [longitude, latitude] */
  coordinates: Array<[number, number]>;
}

export interface CityFaultProximity {
  fault: IranMajorFault;
  surfaceDistanceKm: number;
  hypocentralDistanceKm: number;
  closestPoint: { lat: number; lon: number };
}

export interface FaultCityImpact {
  cityId: string;
  cityNameFa: string;
  provinceFa: string;
  lat: number;
  lon: number;
  surfaceDistanceKm: number;
  hypocentralDistanceKm: number;
  pWaveArrivalSec: number;
  sWaveArrivalSec: number;
  warningLeadSec: number;
  pgaG: number;
  pgvCmPerSec: number;
  mmiNumeric: number;
  mmiRoman: string;
  shakingLabelFa: string;
}

export interface FaultRuptureScenarioSpec {
  faultId: string;
  magnitude: number;
  focalDepthKm: number;
  epicenterLat?: number;
  epicenterLon?: number;
  targetCityId?: string;
}

export interface FaultRuptureScenarioResult {
  fault: IranMajorFault;
  scenarioMagnitude: number;
  focalDepthKm: number;
  ruptureEpicenter: { lat: number; lon: number };
  surfaceRuptureLengthKm: number;
  ruptureAreaKm2: number;
  meanSlipMeters: number;
  expectedAftershocksM4_24h: number;
  expectedAftershocksM4_7d: number;
  primaryCityImpact: FaultCityImpact | null;
  affectedCities: FaultCityImpact[];
  methodologyNoteFa: string;
}


