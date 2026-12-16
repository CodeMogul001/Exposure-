export type Timeframe = '1H' | '4H' | '24H' | '7D' | '30D';

export type ConnectionState = 'CONNECTED' | 'SYNCING' | 'STALE' | 'DISCONNECTED';

export type DataMode = 'live_centaur' | 'stale_centaur' | 'disconnected' | 'demo_preview';

export type DataProvenance =
  | 'api_fact'
  | 'platform_calculated'
  | 'ai_explanation'
  | 'demo_synthetic';

export interface SectorFactor {
  id: string;
  name: string;
  sector: string;
  description: string;
  macroDriver: string;
  historicalCorrelationNote: string;
}

export interface Asset {
  id: string;
  symbol: string;
  name: string;
  sectorId: string;
  sectorName: string;
  factorIds: string[];
  priceUsd: number | null;
  priceChange24hPct: number | null;
  provenance: DataProvenance;
}

export interface Trader {
  id: string;
  handle: string;
  displayName: string;
  platform: 'X' | 'TELEGRAM' | 'MULTI';
  rank: number | null;
  verified: boolean;
  winRatePct: number | null;
  avgRoiPct: number | null;
  sharpeRatio: number | null;
  totalTrades: number | null;
  focusStyle: string;
  provenance: DataProvenance;
}

export interface Position {
  id: string;
  traderId: string;
  traderHandle: string;
  assetId: string;
  assetSymbol: string;
  direction: 'long' | 'short';
  status: 'open' | 'closed';
  entryPrice: number | null;
  entryTimestamp: string;
  closedTimestamp: string | null;
  notionalWeightUsd: number | null;
  return1dPct: number | null;
  return7dPct: number | null;
  return30dPct: number | null;
  sourceUrl: string | null;
  impliedFlag: boolean;
  provenance: DataProvenance;
}

export interface ExposureEvent {
  id: string;
  actionType: 'OPEN' | 'INCREASE' | 'REDUCE' | 'CLOSE' | 'REVERSAL';
  rawEventType?: string;
  positionId: string;
  messageId?: string | null;
  traderId: string;
  traderHandle: string;
  assetId: string;
  assetSymbol: string;
  direction: 'long' | 'short';
  price: number | null;
  sizeDeltaUsd: number | null;
  timestamp: string;
  platform: 'X' | 'TELEGRAM';
  sourceUrl: string | null;
  rawExcerpt: string | null;
  impliedFlag: boolean;
  lateFlag: boolean;
  retrospectiveFlag?: boolean;
  significanceScore: number;
  summary: string;
  provenance: DataProvenance;
}

export interface CrowdingComponents {
  traderParticipation: number;
  directionalAgreement: number;
  relativeWeight: number | null;
  topTraderConcentration: number;
  historicalShift: number;
}

export interface CrowdingContributor {
  traderId: string;
  handle: string;
  direction: 'long' | 'short';
  rank: number | null;
  notionalWeightUsd: number | null;
}

export interface CrowdingMetric {
  assetId: string;
  assetSymbol: string;
  assetName: string;
  sectorName: string;
  score: number;
  category: 'Low' | 'Moderate' | 'Elevated' | 'Highly Concentrated';
  crowdDirection: 'Long' | 'Short' | 'Balanced';
  activeTraders: number;
  longTraders: number;
  shortTraders: number;
  longPct: number;
  shortPct: number;
  scoreChangeWindow: number | null;
  components: CrowdingComponents;
  unavailableComponents: string[];
  contributingTraders: CrowdingContributor[];
  alertMessage: string | null;
  methodologyNote: string;
  provenance: DataProvenance;
}

export interface GraphNode {
  id: string;
  kind: 'trader' | 'asset' | 'sector';
  label: string;
  sublabel: string;
  sectorId?: string;
  sectorName?: string;
  magnitude: number;
  longRatio: number;
  positionCount: number;
  crowdingScore?: number;
  provenance: DataProvenance;
}

export interface GraphLink {
  id: string;
  source: string;
  target: string;
  kind: 'position' | 'sector_membership' | 'shared_factor';
  direction?: 'long' | 'short';
  weight: number;
  label: string;
  provenance: DataProvenance;
}

export interface SharedExposureCluster {
  factorId: string;
  factorName: string;
  sector: string;
  assets: string[];
  traderCount: number;
  traders: string[];
  netDirection: 'Long' | 'Short' | 'Mixed';
  directionalAgreementPct: number;
  explanation: string;
}

export interface ExposureGraphData {
  nodes: GraphNode[];
  links: GraphLink[];
  sharedClusters: SharedExposureCluster[];
}

export interface ExposureShiftSeriesPoint {
  timestamp: string;
  label: string;
  longExposureCount: number;
  shortExposureCount: number;
  netDirectionalCount: number;
  longNotionalUsd: number | null;
  shortNotionalUsd: number | null;
  activeTraders: number;
  openings: number;
  increases: number;
  reductions: number;
  closures: number;
  provenance: DataProvenance;
}

export type RiskCategory =
  | 'Concentration Risk'
  | 'Directional Crowding'
  | 'Shared Market Exposure'
  | 'Trader Dependency'
  | 'Position Reversal'
  | 'Sector Exposure';

export interface RiskFinding {
  id: string;
  category: RiskCategory;
  severity: 'low' | 'moderate' | 'elevated' | 'critical';
  title: string;
  summary: string;
  supportingData: Array<{
    label: string;
    value: string;
    provenance: DataProvenance;
  }>;
  relevantTraders: string[];
  relevantAssets: string[];
  timeframe: Timeframe;
  confidenceLevel: 'High' | 'Moderate' | 'Exploratory';
  limitations: string;
  evidenceView: 'graph' | 'crowding' | 'shifts' | 'traders';
  evidenceTargetId?: string;
}

export interface AiRiskExplanation {
  findingId?: string;
  category: RiskCategory;
  finding: string;
  supportingData: Array<{
    metric: string;
    value: string;
    provenance: string;
  }>;
  relevantTraders: string[];
  relevantAssets: string[];
  timeframe: Timeframe;
  confidenceLevel: 'High' | 'Moderate' | 'Exploratory';
  limitations: string;
  generatedAt: string;
  modelUsed: string;
  provenance: 'ai_explanation';
}

export interface SummaryMetricCard {
  id: string;
  label: string;
  value: string;
  numericValue: number | null;
  changePct: number | null;
  changeLabel: string;
  description: string;
  methodology: string;
  recordsAnalyzed: number;
  unavailableReason?: string;
  sparkline: number[];
  provenance: DataProvenance;
  tone: 'neutral' | 'emerald' | 'blue' | 'amber' | 'red';
}

export interface AssetConcentrationSummary {
  assetId: string;
  symbol: string;
  name: string;
  sectorName: string;
  activePositions: number;
  uniqueTraders: number;
  longPositions: number;
  shortPositions: number;
  aggregateExposureUsd: number | null;
  crowdingScore: number;
  exposureChangePct: number | null;
  provenance: DataProvenance;
}

export interface DataAuditMetadata {
  source: string;
  lastSuccessfulSync: string | null;
  recordsAnalyzed: {
    events: number;
    positions: number;
    traders: number;
    assets: number;
  };
  endpointsQueried: string[];
  rawFactsVsCalculatedNote: string;
  limitations: string[];
}

export interface ApiConnectionStatus {
  mode: DataMode;
  connectionState: ConnectionState;
  connected: boolean;
  credentialsConfigured: boolean;
  provider: string;
  baseUrl: string;
  lastUpdated: string | null;
  lastAttemptedAt: string;
  cacheTtlSeconds: number;
  rateLimitRemaining: number | null;
  marketStatus: '24/7 Continuous Markets' | 'Active Session';
  notice: string;
  errorCode?: number | null;
  isStale: boolean;
}

export interface ExposureSnapshot {
  timeframe: Timeframe;
  apiStatus: ApiConnectionStatus;
  audit: DataAuditMetadata;
  summaryCards: SummaryMetricCard[];
  sectors: SectorFactor[];
  assets: Asset[];
  traders: Trader[];
  positions: Position[];
  events: ExposureEvent[];
  crowding: CrowdingMetric[];
  topConcentratedAssets: AssetConcentrationSummary[];
  largestExposureChanges: AssetConcentrationSummary[];
  graph: ExposureGraphData;
  shiftSeries: ExposureShiftSeriesPoint[];
  riskFindings: RiskFinding[];
  dataLimitations: string[];
}
