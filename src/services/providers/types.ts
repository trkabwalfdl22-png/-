import type {
  DataSourceStatus,
  EarthquakeEvent,
  SeismicStation,
  StationChannelMetadata,
  WaveformAnalysisResult,
} from '../../types/seismic';

export const IRAN_DEFAULT_BBOX = {
  minLat: 24.0,
  maxLat: 40.2,
  minLon: 43.5,
  maxLon: 64.0,
} as const;

export interface EventQueryParams {
  window?: '1h' | '24h' | '7d' | '30d' | '90d' | '365d';
  startIso?: string;
  endIso?: string;
  minMag?: number;
  maxDepth?: number;
  province?: string;
  bbox?: {
    minLat: number;
    maxLat: number;
    minLon: number;
    maxLon: number;
  };
  limit?: number;
}

export interface ProviderEventResult {
  events: EarthquakeEvent[];
  globalCount?: number;
  status: DataSourceStatus;
  error?: string;
}

export interface ProviderStationResult {
  stations: SeismicStation[];
  status: DataSourceStatus;
  error?: string;
}

export interface EarthquakeProviderAdapter {
  readonly id: string;
  readonly nameFa: string;
  fetchRecentFeed(): Promise<ProviderEventResult>;
  queryEvents(params: EventQueryParams): Promise<{
    events: EarthquakeEvent[];
    error?: string;
    latencyMs?: number;
    httpStatus?: number;
  }>;
  probeHealth(): Promise<DataSourceStatus>;
}

export interface StationProviderAdapter {
  readonly id: string;
  readonly nameFa: string;
  discoverStations(bbox?: typeof IRAN_DEFAULT_BBOX): Promise<ProviderStationResult>;
  fetchStationInstrumentation(
    network: string,
    station: string
  ): Promise<{ channels: StationChannelMetadata[]; error?: string }>;
}

export interface WaveformProviderAdapter {
  readonly id: string;
  readonly nameFa: string;
  probeHealth(): Promise<DataSourceStatus>;
  fetchWaveform(params: {
    network: string;
    station: string;
    channel: string;
    location: string;
    durationSec: number;
    endOffsetMinutes: number;
  }): Promise<{ waveform: WaveformAnalysisResult | null; error?: string }>;
}
