import type {
  Asset,
  ExposureEvent,
  Position,
  SectorFactor,
  Timeframe,
  Trader,
} from '../src/types/exposure.ts';

/**
 * Explicit Market Sector & Underlying Risk Factor Mapping Layer.
 * Never treats simple asset ticker similarity as correlation without explicit factor definitions.
 */
export const EXPLICIT_SECTORS: SectorFactor[] = [
  {
    id: 'factor-eth-beta',
    name: 'Ethereum Beta & Liquid Staking',
    sector: 'Ethereum Ecosystem',
    description:
      'Assets whose implied volatility, staking yield demand, and L2 activity scale directly with Ethereum network beta.',
    macroDriver: 'ETH/BTC ratio, validator staking flows, and L2 blob fee expansion',
    historicalCorrelationNote:
      'Observed 90D rolling beta between LDO, ARB, ENA and ETH ranges from 1.25x to 1.75x during risk-on expansions.',
  },
  {
    id: 'factor-ai-compute',
    name: 'AI Compute & Decentralized GPU',
    sector: 'AI Infrastructure',
    description:
      'Tokens linked to decentralized compute markets, inference networks, and semiconductor capex sentiment.',
    macroDriver: 'AI hyperscaler capex cycles and high-beta momentum rotation',
    historicalCorrelationNote:
      'TAO, RNDR, and FET exhibit tight narrative co-movement; drawdowns amplify when momentum reverses.',
  },
  {
    id: 'factor-sol-ecosystem',
    name: 'Solana High-Throughput Execution',
    sector: 'Solana Ecosystem',
    description:
      'High-beta execution layer and DEX/oracle liquidity assets concentrated in Solana orderflow.',
    macroDriver: 'On-chain DEX volume velocity and retail perpetual funding rates',
    historicalCorrelationNote:
      'JUP and PYTH share elevated downside beta to SOL spot liquidity shocks.',
  },
  {
    id: 'factor-macro-liquidity',
    name: 'Global Dollar Liquidity & ETF Flows',
    sector: 'Macro Digital Store of Value',
    description:
      'Primary macro-sensitive digital collateral responding to real yields, DXY direction, and institutional ETF inflows.',
    macroDriver: 'US real yields, Treasury liquidity, and spot ETF net creation',
    historicalCorrelationNote:
      'BTC acts as the primary liquidity anchor; ONDO also responds to US Treasury rate expectations.',
  },
  {
    id: 'factor-rwa-yield',
    name: 'Tokenized Yield & RWA Credit',
    sector: 'Real-World Assets',
    description:
      'Protocols bridging on-chain collateral to off-chain short-duration sovereign yields and structured credit.',
    macroDriver: 'Front-end Fed funds expectations and stablecoin supply growth',
    historicalCorrelationNote:
      'Lower beta to memetic flows, higher sensitivity to rate-cut repricing.',
  },
];

export const ASSET_SECTOR_CATALOG: Record<
  string,
  { name: string; sectorId: string; factorIds: string[]; refPrice: number; change24h: number }
> = {
  BTC: {
    name: 'Bitcoin',
    sectorId: 'factor-macro-liquidity',
    factorIds: ['factor-macro-liquidity'],
    refPrice: 94280,
    change24h: 2.14,
  },
  ETH: {
    name: 'Ethereum',
    sectorId: 'factor-eth-beta',
    factorIds: ['factor-eth-beta', 'factor-macro-liquidity'],
    refPrice: 3420,
    change24h: 1.85,
  },
  LDO: {
    name: 'Lido DAO',
    sectorId: 'factor-eth-beta',
    factorIds: ['factor-eth-beta'],
    refPrice: 2.18,
    change24h: 4.12,
  },
  ARB: {
    name: 'Arbitrum',
    sectorId: 'factor-eth-beta',
    factorIds: ['factor-eth-beta'],
    refPrice: 1.14,
    change24h: 3.05,
  },
  ENA: {
    name: 'Ethena',
    sectorId: 'factor-eth-beta',
    factorIds: ['factor-eth-beta', 'factor-rwa-yield'],
    refPrice: 0.96,
    change24h: 5.64,
  },
  SOL: {
    name: 'Solana',
    sectorId: 'factor-sol-ecosystem',
    factorIds: ['factor-sol-ecosystem'],
    refPrice: 214.5,
    change24h: -0.92,
  },
  JUP: {
    name: 'Jupiter',
    sectorId: 'factor-sol-ecosystem',
    factorIds: ['factor-sol-ecosystem'],
    refPrice: 1.28,
    change24h: -2.15,
  },
  PYTH: {
    name: 'Pyth Network',
    sectorId: 'factor-sol-ecosystem',
    factorIds: ['factor-sol-ecosystem'],
    refPrice: 0.49,
    change24h: -1.4,
  },
  TAO: {
    name: 'Bittensor',
    sectorId: 'factor-ai-compute',
    factorIds: ['factor-ai-compute'],
    refPrice: 548.2,
    change24h: 6.32,
  },
  RNDR: {
    name: 'Render',
    sectorId: 'factor-ai-compute',
    factorIds: ['factor-ai-compute'],
    refPrice: 8.74,
    change24h: 4.88,
  },
  FET: {
    name: 'Artificial Superintelligence',
    sectorId: 'factor-ai-compute',
    factorIds: ['factor-ai-compute'],
    refPrice: 1.62,
    change24h: 3.91,
  },
  ONDO: {
    name: 'Ondo Finance',
    sectorId: 'factor-rwa-yield',
    factorIds: ['factor-rwa-yield', 'factor-macro-liquidity'],
    refPrice: 1.48,
    change24h: -1.12,
  },
};

function hoursAgo(h: number): string {
  return new Date(Date.now() - h * 3600 * 1000).toISOString();
}

export function buildDemoDataset(timeframe: Timeframe): {
  assets: Asset[];
  traders: Trader[];
  positions: Position[];
  events: ExposureEvent[];
} {
  const sectorMap = new Map(EXPLICIT_SECTORS.map((s) => [s.id, s]));

  const assets: Asset[] = Object.entries(ASSET_SECTOR_CATALOG).map(([symbol, meta], idx) => {
    const sector = sectorMap.get(meta.sectorId)!;
    return {
      id: `asset-${symbol.toLowerCase()}`,
      symbol,
      name: meta.name,
      sectorId: sector.id,
      sectorName: sector.sector,
      factorIds: meta.factorIds,
      priceUsd: meta.refPrice,
      priceChange24hPct: meta.change24h,
      provenance: 'demo_synthetic',
    };
  });

  const traders: Trader[] = [
    {
      id: 'tr-1',
      handle: '@MacroVortex',
      displayName: 'Macro Vortex',
      platform: 'X',
      rank: 1,
      verified: true,
      winRatePct: 68.4,
      avgRoiPct: 14.2,
      sharpeRatio: 2.34,
      totalTrades: 94,
      focusStyle: 'Cross-Asset Liquidity & BTC Basis',
      provenance: 'demo_synthetic',
    },
    {
      id: 'tr-2',
      handle: '@DeltaNeutralist',
      displayName: 'Delta Neutralist',
      platform: 'X',
      rank: 2,
      verified: true,
      winRatePct: 64.1,
      avgRoiPct: 9.8,
      sharpeRatio: 2.11,
      totalTrades: 118,
      focusStyle: 'ETH Ecosystem Relative Value',
      provenance: 'demo_synthetic',
    },
    {
      id: 'tr-3',
      handle: '@ApexFlowDesk',
      displayName: 'Apex Flow Desk',
      platform: 'TELEGRAM',
      rank: 3,
      verified: true,
      winRatePct: 61.5,
      avgRoiPct: 16.4,
      sharpeRatio: 1.88,
      totalTrades: 73,
      focusStyle: 'Momentum & Compute Breakouts',
      provenance: 'demo_synthetic',
    },
    {
      id: 'tr-4',
      handle: '@YieldCurveOps',
      displayName: 'Yield Curve Ops',
      platform: 'X',
      rank: 4,
      verified: true,
      winRatePct: 59.0,
      avgRoiPct: 8.6,
      sharpeRatio: 1.79,
      totalTrades: 62,
      focusStyle: 'Staking Yield & RWA Carry',
      provenance: 'demo_synthetic',
    },
    {
      id: 'tr-5',
      handle: '@SolanaFlow',
      displayName: 'Solana Flow',
      platform: 'TELEGRAM',
      rank: 5,
      verified: true,
      winRatePct: 57.8,
      avgRoiPct: 19.3,
      sharpeRatio: 1.54,
      totalTrades: 142,
      focusStyle: 'High-Throughput Execution & Perps',
      provenance: 'demo_synthetic',
    },
    {
      id: 'tr-6',
      handle: '@OnChainBasis',
      displayName: 'On-Chain Basis',
      platform: 'X',
      rank: 6,
      verified: true,
      winRatePct: 62.2,
      avgRoiPct: 11.1,
      sharpeRatio: null, // Explicitly unavailable to test null-safe UI
      totalTrades: 51,
      focusStyle: 'Funding Rate & Spot Divergence',
      provenance: 'demo_synthetic',
    },
    {
      id: 'tr-7',
      handle: '@VolSurfaceLab',
      displayName: 'Vol Surface Lab',
      platform: 'X',
      rank: 7,
      verified: true,
      winRatePct: 55.4,
      avgRoiPct: 12.7,
      sharpeRatio: 1.62,
      totalTrades: 88,
      focusStyle: 'Skew & Dispersion Positioning',
      provenance: 'demo_synthetic',
    },
    {
      id: 'tr-8',
      handle: '@TapeReaderX',
      displayName: 'Tape Reader X',
      platform: 'X',
      rank: 8,
      verified: true,
      winRatePct: 53.9,
      avgRoiPct: 7.4,
      sharpeRatio: 1.38,
      totalTrades: 164,
      focusStyle: 'Intraday Orderflow & Reversals',
      provenance: 'demo_synthetic',
    },
    {
      id: 'tr-9',
      handle: '@CarryTradeDesk',
      displayName: 'Carry Trade Desk',
      platform: 'TELEGRAM',
      rank: 9,
      verified: true,
      winRatePct: 60.1,
      avgRoiPct: 6.9,
      sharpeRatio: 1.92,
      totalTrades: 45,
      focusStyle: 'Structural Macro & Treasury Tokenization',
      provenance: 'demo_synthetic',
    },
    {
      id: 'tr-10',
      handle: '@ComputeAlpha',
      displayName: 'Compute Alpha',
      platform: 'X',
      rank: 10,
      verified: true,
      winRatePct: 56.2,
      avgRoiPct: 15.8,
      sharpeRatio: 1.41,
      totalTrades: 67,
      focusStyle: 'AI Compute & GPU Infrastructure',
      provenance: 'demo_synthetic',
    },
    {
      id: 'tr-11',
      handle: '@LiquidityPulse',
      displayName: 'Liquidity Pulse',
      platform: 'TELEGRAM',
      rank: 11,
      verified: true,
      winRatePct: null, // Intentionally unavailable
      avgRoiPct: 10.5,
      sharpeRatio: null,
      totalTrades: 39,
      focusStyle: 'ETF Net Flow & Macro Timing',
      provenance: 'demo_synthetic',
    },
    {
      id: 'tr-12',
      handle: '@AsymmetricBeta',
      displayName: 'Asymmetric Beta',
      platform: 'X',
      rank: 12,
      verified: true,
      winRatePct: 52.1,
      avgRoiPct: 13.4,
      sharpeRatio: 1.29,
      totalTrades: 83,
      focusStyle: 'L2 Rotation & Asymmetric Calls',
      provenance: 'demo_synthetic',
    },
  ];

  const traderById = new Map(traders.map((t) => [t.id, t]));
  const posSpec: Array<{
    id: string;
    traderId: string;
    symbol: string;
    direction: 'long' | 'short';
    status: 'open' | 'closed';
    entryHoursAgo: number;
    closedHoursAgo?: number;
    entryPrice: number;
    notionalWeightUsd: number | null;
    r1d: number | null;
    r7d: number | null;
    r30d: number | null;
    implied?: boolean;
  }> = [
    // BTC Heavy Long Crowding (8 longs, 1 short)
    { id: 'pos-101', traderId: 'tr-1', symbol: 'BTC', direction: 'long', status: 'open', entryHoursAgo: 18, entryPrice: 91850, notionalWeightUsd: 2450000, r1d: 2.6, r7d: 5.4, r30d: null },
    { id: 'pos-102', traderId: 'tr-2', symbol: 'BTC', direction: 'long', status: 'open', entryHoursAgo: 14, entryPrice: 92400, notionalWeightUsd: 1650000, r1d: 2.0, r7d: null, r30d: null },
    { id: 'pos-103', traderId: 'tr-3', symbol: 'BTC', direction: 'long', status: 'open', entryHoursAgo: 9, entryPrice: 93120, notionalWeightUsd: 1920000, r1d: 1.2, r7d: null, r30d: null },
    { id: 'pos-104', traderId: 'tr-6', symbol: 'BTC', direction: 'long', status: 'open', entryHoursAgo: 36, entryPrice: 89400, notionalWeightUsd: 1180000, r1d: 3.1, r7d: 7.8, r30d: null },
    { id: 'pos-105', traderId: 'tr-7', symbol: 'BTC', direction: 'long', status: 'open', entryHoursAgo: 6, entryPrice: 93600, notionalWeightUsd: 950000, r1d: 0.7, r7d: null, r30d: null },
    { id: 'pos-106', traderId: 'tr-9', symbol: 'BTC', direction: 'long', status: 'open', entryHoursAgo: 110, entryPrice: 86200, notionalWeightUsd: 1420000, r1d: 2.1, r7d: 9.4, r30d: 14.2 },
    { id: 'pos-107', traderId: 'tr-11', symbol: 'BTC', direction: 'long', status: 'open', entryHoursAgo: 4, entryPrice: 93950, notionalWeightUsd: null, r1d: 0.35, r7d: null, r30d: null, implied: true },
    { id: 'pos-108', traderId: 'tr-8', symbol: 'BTC', direction: 'short', status: 'open', entryHoursAgo: 2, entryPrice: 94410, notionalWeightUsd: 420000, r1d: -0.14, r7d: null, r30d: null },

    // Hidden Shared ETH Beta Exposure across ETH, LDO, ARB, ENA (looks diversified by ticker, unified by factor!)
    { id: 'pos-201', traderId: 'tr-1', symbol: 'LDO', direction: 'long', status: 'open', entryHoursAgo: 22, entryPrice: 2.04, notionalWeightUsd: 890000, r1d: 6.8, r7d: null, r30d: null },
    { id: 'pos-202', traderId: 'tr-2', symbol: 'ETH', direction: 'long', status: 'open', entryHoursAgo: 48, entryPrice: 3290, notionalWeightUsd: 1750000, r1d: 1.9, r7d: 4.1, r30d: null },
    { id: 'pos-203', traderId: 'tr-4', symbol: 'ENA', direction: 'long', status: 'open', entryHoursAgo: 16, entryPrice: 0.89, notionalWeightUsd: 1120000, r1d: 7.8, r7d: null, r30d: null },
    { id: 'pos-204', traderId: 'tr-6', symbol: 'ARB', direction: 'long', status: 'open', entryHoursAgo: 28, entryPrice: 1.08, notionalWeightUsd: 780000, r1d: 5.5, r7d: null, r30d: null },
    { id: 'pos-205', traderId: 'tr-12', symbol: 'ARB', direction: 'long', status: 'open', entryHoursAgo: 11, entryPrice: 1.11, notionalWeightUsd: 640000, r1d: 2.7, r7d: null, r30d: null },
    { id: 'pos-206', traderId: 'tr-7', symbol: 'LDO', direction: 'long', status: 'open', entryHoursAgo: 19, entryPrice: 2.09, notionalWeightUsd: 530000, r1d: 4.3, r7d: null, r30d: null },
    { id: 'pos-207', traderId: 'tr-12', symbol: 'ETH', direction: 'long', status: 'open', entryHoursAgo: 64, entryPrice: 3210, notionalWeightUsd: 680000, r1d: 2.1, r7d: 6.5, r30d: null },
    { id: 'pos-208', traderId: 'tr-4', symbol: 'ETH', direction: 'long', status: 'open', entryHoursAgo: 80, entryPrice: 3180, notionalWeightUsd: 910000, r1d: 1.8, r7d: 7.5, r30d: null },
    { id: 'pos-209', traderId: 'tr-11', symbol: 'ENA', direction: 'long', status: 'open', entryHoursAgo: 7, entryPrice: 0.92, notionalWeightUsd: null, r1d: 4.3, r7d: null, r30d: null },

    // AI Compute Cluster (TAO, RNDR, FET)
    { id: 'pos-301', traderId: 'tr-3', symbol: 'TAO', direction: 'long', status: 'open', entryHoursAgo: 12, entryPrice: 512.0, notionalWeightUsd: 1340000, r1d: 7.1, r7d: null, r30d: null },
    { id: 'pos-302', traderId: 'tr-10', symbol: 'TAO', direction: 'long', status: 'open', entryHoursAgo: 32, entryPrice: 498.5, notionalWeightUsd: 1580000, r1d: 6.4, r7d: 12.8, r30d: null },
    { id: 'pos-303', traderId: 'tr-10', symbol: 'RNDR', direction: 'long', status: 'open', entryHoursAgo: 20, entryPrice: 8.21, notionalWeightUsd: 860000, r1d: 6.5, r7d: null, r30d: null },
    { id: 'pos-304', traderId: 'tr-5', symbol: 'RNDR', direction: 'long', status: 'open', entryHoursAgo: 15, entryPrice: 8.35, notionalWeightUsd: 710000, r1d: 4.7, r7d: null, r30d: null },
    { id: 'pos-305', traderId: 'tr-3', symbol: 'FET', direction: 'long', status: 'open', entryHoursAgo: 8, entryPrice: 1.54, notionalWeightUsd: 620000, r1d: 5.2, r7d: null, r30d: null },
    { id: 'pos-306', traderId: 'tr-8', symbol: 'TAO', direction: 'short', status: 'open', entryHoursAgo: 3, entryPrice: 551.0, notionalWeightUsd: 390000, r1d: 0.5, r7d: null, r30d: null },

    // Solana Ecosystem Short / Reversal Pressure (SOL, JUP, PYTH)
    { id: 'pos-401', traderId: 'tr-5', symbol: 'SOL', direction: 'long', status: 'open', entryHoursAgo: 96, entryPrice: 204.2, notionalWeightUsd: 1450000, r1d: -0.9, r7d: 5.0, r30d: 18.4 },
    { id: 'pos-402', traderId: 'tr-7', symbol: 'SOL', direction: 'short', status: 'open', entryHoursAgo: 5, entryPrice: 217.8, notionalWeightUsd: 840000, r1d: 1.5, r7d: null, r30d: null },
    { id: 'pos-403', traderId: 'tr-8', symbol: 'SOL', direction: 'short', status: 'open', entryHoursAgo: 10, entryPrice: 218.4, notionalWeightUsd: 610000, r1d: 1.8, r7d: null, r30d: null },
    { id: 'pos-404', traderId: 'tr-2', symbol: 'JUP', direction: 'short', status: 'open', entryHoursAgo: 13, entryPrice: 1.33, notionalWeightUsd: 480000, r1d: 3.7, r7d: null, r30d: null },
    { id: 'pos-405', traderId: 'tr-6', symbol: 'PYTH', direction: 'short', status: 'open', entryHoursAgo: 17, entryPrice: 0.52, notionalWeightUsd: 370000, r1d: 5.8, r7d: null, r30d: null },
    { id: 'pos-406', traderId: 'tr-5', symbol: 'JUP', direction: 'long', status: 'closed', entryHoursAgo: 140, closedHoursAgo: 14, entryPrice: 1.19, notionalWeightUsd: 520000, r1d: 2.2, r7d: 8.4, r30d: null },

    // RWA / Yield Contrarian Positioning (ONDO)
    { id: 'pos-501', traderId: 'tr-9', symbol: 'ONDO', direction: 'short', status: 'open', entryHoursAgo: 21, entryPrice: 1.53, notionalWeightUsd: 740000, r1d: 3.3, r7d: null, r30d: null },
    { id: 'pos-502', traderId: 'tr-4', symbol: 'ONDO', direction: 'long', status: 'open', entryHoursAgo: 180, entryPrice: 1.31, notionalWeightUsd: 590000, r1d: -1.1, r7d: 6.2, r30d: 12.9 },
    { id: 'pos-503', traderId: 'tr-1', symbol: 'SOL', direction: 'long', status: 'closed', entryHoursAgo: 210, closedHoursAgo: 26, entryPrice: 189.0, notionalWeightUsd: 1300000, r1d: 1.4, r7d: 9.1, r30d: 15.2 },
  ];

  const positions: Position[] = posSpec.map((p) => {
    const trader = traderById.get(p.traderId)!;
    return {
      id: p.id,
      traderId: p.traderId,
      traderHandle: trader.handle,
      assetId: `asset-${p.symbol.toLowerCase()}`,
      assetSymbol: p.symbol,
      direction: p.direction,
      status: p.status,
      entryPrice: p.entryPrice,
      entryTimestamp: hoursAgo(p.entryHoursAgo),
      closedTimestamp: p.closedHoursAgo ? hoursAgo(p.closedHoursAgo) : null,
      notionalWeightUsd: p.notionalWeightUsd,
      return1dPct: p.r1d,
      return7dPct: p.r7d,
      return30dPct: p.r30d,
      sourceUrl: `https://x.com/${trader.handle.replace('@', '')}/status/${p.id}`,
      impliedFlag: Boolean(p.implied),
      provenance: 'demo_synthetic',
    };
  });

  const eventSpecs: Array<{
    id: string;
    actionType: ExposureEvent['actionType'];
    positionId: string;
    traderId: string;
    symbol: string;
    direction: 'long' | 'short';
    price: number;
    sizeDeltaUsd: number | null;
    hAgo: number;
    summary: string;
    rawExcerpt: string;
    implied?: boolean;
    late?: boolean;
    sig: number;
  }> = [
    {
      id: 'evt-1',
      actionType: 'OPEN',
      positionId: 'pos-107',
      traderId: 'tr-11',
      symbol: 'BTC',
      direction: 'long',
      price: 93950,
      sizeDeltaUsd: null,
      hAgo: 4,
      summary: 'Opened BTC long tracking spot ETF morning creation flow',
      rawExcerpt: 'Adding BTC long exposure into US open on sustained ETF net inflows.',
      implied: true,
      sig: 84,
    },
    {
      id: 'evt-2',
      actionType: 'REVERSAL',
      positionId: 'pos-402',
      traderId: 'tr-7',
      symbol: 'SOL',
      direction: 'short',
      price: 217.8,
      sizeDeltaUsd: 840000,
      hAgo: 5,
      summary: 'Reversed SOL bias to short after perpetual funding stretched',
      rawExcerpt: 'Flipping tactical SOL hedge short at 217.8; funding skew overextended vs ETH.',
      sig: 91,
    },
    {
      id: 'evt-3',
      actionType: 'INCREASE',
      positionId: 'pos-103',
      traderId: 'tr-3',
      symbol: 'BTC',
      direction: 'long',
      price: 93120,
      sizeDeltaUsd: 680000,
      hAgo: 6.5,
      summary: 'Increased BTC long position by +35% on breakout confirmation',
      rawExcerpt: 'Scaled BTC long higher above 93.1k structure.',
      sig: 86,
    },
    {
      id: 'evt-4',
      actionType: 'OPEN',
      positionId: 'pos-305',
      traderId: 'tr-3',
      symbol: 'FET',
      direction: 'long',
      price: 1.54,
      sizeDeltaUsd: 620000,
      hAgo: 8,
      summary: 'Opened FET long alongside existing TAO exposure (AI Compute cluster)',
      rawExcerpt: 'Entering FET long to pair with TAO core compute position.',
      sig: 78,
    },
    {
      id: 'evt-5',
      actionType: 'REDUCE',
      positionId: 'pos-401',
      traderId: 'tr-5',
      symbol: 'SOL',
      direction: 'long',
      price: 215.9,
      sizeDeltaUsd: -410000,
      hAgo: 9.5,
      summary: 'Trimmed SOL spot/perp long after JUP exit',
      rawExcerpt: 'Taking 25% off SOL long as Solana ecosystem breadth softens.',
      sig: 74,
    },
    {
      id: 'evt-6',
      actionType: 'OPEN',
      positionId: 'pos-205',
      traderId: 'tr-12',
      symbol: 'ARB',
      direction: 'long',
      price: 1.11,
      sizeDeltaUsd: 640000,
      hAgo: 11,
      summary: 'Opened ARB long, compounding Ethereum L2 beta concentration',
      rawExcerpt: 'Rotating into ARB long; L2 TVL catching bid behind ETH.',
      sig: 76,
    },
    {
      id: 'evt-7',
      actionType: 'CLOSE',
      positionId: 'pos-406',
      traderId: 'tr-5',
      symbol: 'JUP',
      direction: 'long',
      price: 1.31,
      sizeDeltaUsd: -520000,
      hAgo: 14,
      summary: 'Closed JUP long position completely (+10.1% move)',
      rawExcerpt: 'Flat JUP here, locking gains and stepping aside.',
      sig: 82,
    },
    {
      id: 'evt-8',
      actionType: 'OPEN',
      positionId: 'pos-203',
      traderId: 'tr-4',
      symbol: 'ENA',
      direction: 'long',
      price: 0.89,
      sizeDeltaUsd: 1120000,
      hAgo: 16,
      summary: 'Opened large ENA long driven by ETH basis yield expansion',
      rawExcerpt: 'Size long ENA at 0.89 as ETH perp basis widens.',
      sig: 88,
    },
    {
      id: 'evt-9',
      actionType: 'OPEN',
      positionId: 'pos-501',
      traderId: 'tr-9',
      symbol: 'ONDO',
      direction: 'short',
      price: 1.53,
      sizeDeltaUsd: 740000,
      hAgo: 21,
      summary: 'Opened contrarian ONDO short on front-end rate repricing',
      rawExcerpt: 'Shorting ONDO against BTC long as RWA yield spread compresses.',
      late: true,
      sig: 79,
    },
    {
      id: 'evt-10',
      actionType: 'CLOSE',
      positionId: 'pos-503',
      traderId: 'tr-1',
      symbol: 'SOL',
      direction: 'long',
      price: 216.2,
      sizeDeltaUsd: -1300000,
      hAgo: 26,
      summary: 'Closed full SOL long and rotated exposure into LDO & BTC',
      rawExcerpt: 'Closed SOL long (+14.4%). Rotating risk budget into BTC and ETH staking beta.',
      sig: 93,
    },
    {
      id: 'evt-11',
      actionType: 'INCREASE',
      positionId: 'pos-302',
      traderId: 'tr-10',
      symbol: 'TAO',
      direction: 'long',
      price: 519.4,
      sizeDeltaUsd: 490000,
      hAgo: 31,
      summary: 'Added to TAO long position ahead of subnet liquidity milestone',
      rawExcerpt: 'Adding to TAO core long.',
      sig: 80,
    },
    {
      id: 'evt-12',
      actionType: 'OPEN',
      positionId: 'pos-104',
      traderId: 'tr-6',
      symbol: 'BTC',
      direction: 'long',
      price: 89400,
      sizeDeltaUsd: 1180000,
      hAgo: 36,
      summary: 'Opened BTC long on CME basis normalization',
      rawExcerpt: 'Long BTC at 89.4k.',
      sig: 85,
    },
  ];

  // Adjust event visibility horizon lightly for shorter timeframes while keeping rich context
  const maxHoursByTf: Record<Timeframe, number> = {
    '1H': 8,
    '4H': 14,
    '24H': 32,
    '7D': 168,
    '30D': 720,
  };
  const cutoff = maxHoursByTf[timeframe];

  const events: ExposureEvent[] = eventSpecs
    .filter((e) => (timeframe === '1H' || timeframe === '4H' ? e.hAgo <= cutoff || e.sig >= 84 : true))
    .map((e) => {
      const trader = traderById.get(e.traderId)!;
      return {
        id: e.id,
        actionType: e.actionType,
        positionId: e.positionId,
        traderId: e.traderId,
        traderHandle: trader.handle,
        assetId: `asset-${e.symbol.toLowerCase()}`,
        assetSymbol: e.symbol,
        direction: e.direction,
        price: e.price,
        sizeDeltaUsd: e.sizeDeltaUsd,
        timestamp: hoursAgo(e.hAgo),
        platform: trader.platform === 'TELEGRAM' ? 'TELEGRAM' : 'X',
        sourceUrl: `https://x.com/${trader.handle.replace('@', '')}/status/${e.id}`,
        rawExcerpt: e.rawExcerpt,
        impliedFlag: Boolean(e.implied),
        lateFlag: Boolean(e.late),
        significanceScore: e.sig,
        summary: e.summary,
        provenance: 'demo_synthetic',
      };
    });

  return { assets, traders, positions, events };
}
