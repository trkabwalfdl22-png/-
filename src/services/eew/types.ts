export interface EEWSignalSimulationParams {
  scenarioNameFa: string;
  targetProvinceFa: string;
  epicenterDistanceKm: number;
  focalDepthKm: number;
  simulatedMagnitude: number;
  telemetryLatencySec: number;
  noiseSpikeTestOnly?: boolean;
}

export interface SimulatedStationTrigger {
  stationLabel: string;
  distanceKm: number;
  pArrivalSec: number;
  sArrivalSec: number;
  detectedPickSec: number | null;
  peakStaLta: number;
  passedNoiseFilter: boolean;
}

export interface EEWSimulationStep {
  stepNumber: number;
  stageId: string;
  titleFa: string;
  status: 'passed' | 'blocked' | 'triggered' | 'suppressed';
  summaryFa: string;
  metricText?: string;
}

export interface EEWSimulationResult {
  isSimulation: true;
  generatedAt: string;
  params: EEWSignalSimulationParams;
  stationTriggers: SimulatedStationTrigger[];
  confirmedStationCount: number;
  coincidenceVerified: boolean;
  estimatedMagnitude: number | null;
  hypocentralDistanceKm: number;
  pArrivalTargetSec: number;
  sArrivalTargetSec: number;
  netWarningLeadSec: number;
  alertIssued: boolean;
  alertTierFa: string;
  steps: EEWSimulationStep[];
  disclaimerFa: string;
}

export interface AlertPreferences {
  enabled: boolean;
  provinceFa: string;
  minMagnitude: number;
  soundEnabled: boolean;
  browserPermission: NotificationPermission | 'unsupported';
  updatedAt: string;
}

export interface BackendEEWContract {
  architectureSummaryFa: string;
  websocketEndpoint: string;
  seedlinkProtocol: string;
  restEndpoints: Array<{ method: string; path: string; purposeFa: string }>;
  sampleStreamPayloadJson: string;
  staticHostingLimitationsFa: string[];
}
