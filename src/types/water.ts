export type PageId =
  | 'overview'
  | 'map'
  | 'quality'
  | 'distribution'
  | 'reports'
  | 'intelligence'
  | 'forecast';

export type MapMetric = 'pressure' | 'wqi' | 'storage' | 'leakLoss' | 'outageRisk';

export type StatusLevel = 'nominal' | 'advisory' | 'critical';

export type QualityParamKey =
  | 'ph'
  | 'turbidity'
  | 'chlorine'
  | 'tds'
  | 'dissolvedOxygen'
  | 'nitrate';

export type ReportCategory =
  | 'Pipe Leak'
  | 'Low Pressure'
  | 'Water Quality'
  | 'Valve Fault'
  | 'Unmetered Tap'
  | 'Overflow';

export type ReportSeverity = 'Low' | 'Medium' | 'High' | 'Critical';

export type ReportStatus = 'Open' | 'Assigned' | 'In Progress' | 'Resolved';

export type ValveMode = 'Auto Schedule' | 'Open' | 'Throttled' | 'Maintenance';

export interface Ward {
  id: string;
  code: string;
  name: string;
  zone: 'North' | 'Central' | 'East' | 'South' | 'West';
  population: number;
  households: number;
  assignedWtpId: string;
  pressureBar: number;
  wqi: number;
  storagePct: number;
  leakLossPct: number;
  outageRiskPct: number;
  lpcd: number;
  dailySupplyMld: number;
  dailyDemandMld: number;
  supplyWindow: string;
  status: StatusLevel;
  pumpEnergyKwhPerMld: number;
  polygon: string;
  centroid: { x: number; y: number };
  labelOffset?: { dx: number; dy: number };
  quality: Record<QualityParamKey, number>;
  hourlyProfile: {
    hour: string;
    supplyMld: number;
    demandMld: number;
    pressureBar: number;
  }[];
  lastSampleDate: string;
}

export interface TreatmentPlant {
  id: string;
  name: string;
  zone: string;
  capacityMld: number;
  outputMld: number;
  recoveryPct: number;
  energyIntensity: number;
  status: StatusLevel;
  x: number;
  y: number;
  sourceReservoirId: string;
  commissionYear: number;
}

export interface Reservoir {
  id: string;
  name: string;
  capacityMcm: number;
  currentMcm: number;
  inflowCumecs: number;
  outflowCumecs: number;
  deadStorageMcm: number;
  rainfallDeltaPct: number;
  lastUpdatedLabel: string;
  status: StatusLevel;
  elevationM: number;
}

export interface OverheadTank {
  id: string;
  name: string;
  wardId: string;
  wardName: string;
  zone: 'North' | 'Central' | 'East' | 'South' | 'West';
  capacityMl: number;
  levelPct: number;
  inflowLps: number;
  outflowLps: number;
  valveMode: ValveMode;
  nextScheduledAction: string;
  lastInspection: string;
  notes: string;
  x: number;
  y: number;
}

export interface PipelineSegment {
  id: string;
  name: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
  diameterMm: number;
  flowMld: number;
  status: StatusLevel;
  material: 'DI' | 'MS' | 'HDPE';
}

export interface CitizenReport {
  id: string;
  ticketNumber: string;
  wardId: string;
  wardName: string;
  category: ReportCategory;
  severity: ReportSeverity;
  status: ReportStatus;
  title: string;
  location: string;
  description: string;
  reporterName: string;
  createdAt: string;
  assignedCrew: string;
  resolutionNotes: string;
  coords: { x: number; y: number };
  fieldVerified?: boolean;
  fieldVerifiedBy?: string | null;
  fieldVerifiedAt?: string | null;
}

export type ConfidenceTier = 'Low' | 'Moderate' | 'High';
export type ReliabilityBand = 'Reliable' | 'Watch' | 'At Risk';

export interface ReliabilityFactor {
  key: string;
  label: string;
  weightPct: number;
  rawScore: number;
  contribution: number;
  detail: string;
}

export interface AnomalyDriver {
  feature: string;
  value: number;
  baselineMedian: number;
  unit: string;
  deviationZ: number;
  summary: string;
}

export interface RecurringCluster {
  id: string;
  wardId: string;
  wardCode: string;
  wardName: string;
  zone: string;
  reportCount: number;
  openCount: number;
  verifiedCount: number;
  spanDays: number;
  ticketNumbers: string[];
  severity: 'High' | 'Moderate';
  evidenceConfidence: number;
  confidenceTier: ConfidenceTier;
  evidenceSources: string[];
  explanation: string;
  recommendedAction: string;
}

export interface WardReliabilityScore {
  wardId: string;
  wardCode: string;
  wardName: string;
  zone: string;
  reliabilityScore: number;
  reliabilityBand: ReliabilityBand;
  evidenceConfidence: number;
  confidenceTier: ConfidenceTier;
  evidenceNotes: string[];
  factors: ReliabilityFactor[];
  anomalyScore: number;
  isAnomaly: boolean;
  anomalyDrivers: AnomalyDriver[];
  openReportsCount: number;
  verifiedReportsCount: number;
  unverifiedReportsCount: number;
  recurringClusterCount: number;
}

export interface LeakGateEntry {
  reportId: string;
  ticketNumber: string;
  wardId: string;
  wardName: string;
  title: string;
  category: string;
  status: string;
  fieldVerified: boolean;
  fieldVerifiedBy: string | null;
  fieldVerifiedAt: string | null;
  classification:
    | 'Field-Confirmed Leakage'
    | 'Corroborated Signal · Pending Field Check'
    | 'Unverified Leak Claim';
  isConfirmedLeak: boolean;
  heldBySafetyGate: boolean;
  evidenceConfidence: number;
  confidenceTier: ConfidenceTier;
  evidenceSources: string[];
  rationale: string;
}

export interface IntelligenceResult {
  engineMode: 'python-sklearn' | 'python-stdlib';
  pythonVersion: string;
  sklearnVersion: string | null;
  methods: {
    shortageClustering: string;
    anomalyDetection: string;
    reliabilityScoring: string;
    leakGate: string;
  };
  safetyInvariant: {
    id: string;
    label: string;
    verified: boolean;
  };
  analyzedAt: string;
  summary: {
    recurringClusterCount: number;
    anomalyWardCount: number;
    meanReliabilityScore: number;
    meanEvidenceConfidence: number;
    totalLeakClaims: number;
    heldUnverifiedLeakClaims: number;
    confirmedLeakCount: number;
  };
  recurringClusters: RecurringCluster[];
  wardScores: WardReliabilityScore[];
  leakVerificationGate: LeakGateEntry[];
}

export interface ForecastScenario {
  populationGrowthPct: number;
  rainfallAnomalyPct: number;
  leakRecoveryPct: number;
}

export interface NrwZoneBreakdown {
  zone: string;
  pipeLeaks: number;
  overflow: number;
  meteringDrift: number;
  unmeteredTaps: number;
}

export interface QualityParamMeta {
  key: QualityParamKey;
  label: string;
  shortLabel: string;
  unit: string;
  bisLimit: number;
  bisMin?: number;
  direction: 'max' | 'min' | 'range';
  description: string;
}
