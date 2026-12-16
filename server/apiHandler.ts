import type { ApiConnectionStatus, RiskCategory, Timeframe } from '../src/types/exposure.ts';
import { buildDemoDataset, EXPLICIT_SECTORS } from './demoDataset.ts';
import { buildExposureSnapshot } from './analyticsEngine.ts';
import { generateGroundedRiskExplanation } from './geminiRiskService.ts';

export const VALID_TIMEFRAMES: Timeframe[] = ['1H', '4H', '24H', '7D', '30D'];
export const VALID_CATEGORIES: RiskCategory[] = [
  'Concentration Risk',
  'Directional Crowding',
  'Shared Market Exposure',
  'Trader Dependency',
  'Position Reversal',
  'Sector Exposure',
];

export function parseTimeframe(raw: unknown): Timeframe {
  const str = String(raw || '24H').toUpperCase() as Timeframe;
  return VALID_TIMEFRAMES.includes(str) ? str : '24H';
}

export async function resolveSnapshot(timeframe: Timeframe) {
  const nowIso = new Date().toISOString();
  const demo = buildDemoDataset(timeframe);

  const apiStatus: ApiConnectionStatus = {
    mode: 'demo_preview',
    connectionState: 'CONNECTED',
    connected: false,
    credentialsConfigured: false,
    provider: 'Demonstration Dataset (Synthetic Scenario)',
    baseUrl: 'demo://local-scenario',
    lastUpdated: nowIso,
    lastAttemptedAt: nowIso,
    cacheTtlSeconds: 0,
    rateLimitRemaining: null,
    marketStatus: '24/7 Continuous Markets',
    notice:
      'Running in Demo Mode with deterministic synthetic trading intelligence records across monitored assets, traders, and market factors.',
    isStale: false,
  };

  return buildExposureSnapshot({
    timeframe,
    mode: 'demo_preview',
    apiStatus,
    endpointsQueried: ['Demo Scenario Dataset'],
    sectors: EXPLICIT_SECTORS,
    ...demo,
  });
}

export function getHealthPayload() {
  return {
    ok: true,
    mode: 'demo',
    geminiConfigured: Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
    ),
  };
}

export async function getOverviewPayload(params: {
  timeframe?: unknown;
  refresh?: unknown;
  demo?: unknown;
}) {
  const timeframe = parseTimeframe(params.timeframe);
  return resolveSnapshot(timeframe);
}

export async function postRefreshPayload(params: {
  timeframe?: unknown;
  demo?: unknown;
}) {
  const timeframe = parseTimeframe(params.timeframe);
  return resolveSnapshot(timeframe);
}

export async function getSearchPayload(params: {
  q?: unknown;
  timeframe?: unknown;
  demo?: unknown;
}) {
  const q = String(params.q || '').trim().toLowerCase();
  const timeframe = parseTimeframe(params.timeframe);
  const snapshot = await resolveSnapshot(timeframe);

  if (!q) {
    return {
      query: '',
      assets: [],
      traders: [],
      sectors: [],
      events: [],
    };
  }

  const assets = snapshot.assets.filter(
    (a) =>
      a.symbol.toLowerCase().includes(q) ||
      a.name.toLowerCase().includes(q) ||
      a.sectorName.toLowerCase().includes(q),
  );
  const traders = snapshot.traders.filter(
    (t) =>
      t.handle.toLowerCase().includes(q) ||
      t.displayName.toLowerCase().includes(q) ||
      t.focusStyle.toLowerCase().includes(q),
  );
  const sectors = snapshot.sectors.filter(
    (s) =>
      s.name.toLowerCase().includes(q) ||
      s.sector.toLowerCase().includes(q) ||
      s.macroDriver.toLowerCase().includes(q),
  );
  const events = snapshot.events.filter(
    (e) =>
      e.assetSymbol.toLowerCase().includes(q) ||
      e.traderHandle.toLowerCase().includes(q) ||
      e.summary.toLowerCase().includes(q) ||
      e.actionType.toLowerCase().includes(q),
  );

  return {
    query: q,
    assets: assets.slice(0, 8),
    traders: traders.slice(0, 8),
    sectors: sectors.slice(0, 6),
    events: events.slice(0, 8),
  };
}

export async function postRiskExplainPayload(body: {
  timeframe?: unknown;
  demo?: unknown;
  category?: unknown;
  focusAsset?: unknown;
  focusTrader?: unknown;
  findingId?: unknown;
}): Promise<{ status: number; body: unknown }> {
  const timeframe = parseTimeframe(body?.timeframe);
  const rawCategory = String(body?.category || 'Shared Market Exposure') as RiskCategory;
  const category = VALID_CATEGORIES.includes(rawCategory)
    ? rawCategory
    : 'Shared Market Exposure';
  const focusAsset =
    typeof body?.focusAsset === 'string' && body.focusAsset.trim()
      ? body.focusAsset.trim().slice(0, 20)
      : undefined;
  const focusTrader =
    typeof body?.focusTrader === 'string' && body.focusTrader.trim()
      ? body.focusTrader.trim().slice(0, 40)
      : undefined;
  const findingId =
    typeof body?.findingId === 'string' ? body.findingId.slice(0, 64) : undefined;

  const snapshot = await resolveSnapshot(timeframe);
  const explanation = await generateGroundedRiskExplanation({
    snapshot,
    category,
    focusAsset,
    focusTrader,
    findingId,
  });

  return { status: 200, body: explanation };
}
