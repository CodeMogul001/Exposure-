import type { ApiConnectionStatus, RiskCategory, Timeframe } from '../src/types/exposure.ts';
import { CentaurApiError, centaurService } from './centaurService.ts';
import { buildDemoDataset, EXPLICIT_SECTORS } from './demoDataset.ts';
import { normalizeCentaurBundle } from './normalizer.ts';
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

export async function resolveSnapshot(
  timeframe: Timeframe,
  forceRefresh = false,
  allowDemoPreview = false,
) {
  const nowIso = new Date().toISOString();
  const hasCentaurKey = centaurService.isConfigured();

  // Explicit Demonstration Preview (never silently substituted for live data!)
  if (allowDemoPreview) {
    const demo = buildDemoDataset(timeframe);
    const apiStatus: ApiConnectionStatus = {
      mode: 'demo_preview',
      connectionState: 'DISCONNECTED',
      connected: false,
      credentialsConfigured: hasCentaurKey,
      provider: 'Demonstration Preview (Synthetic Dataset)',
      baseUrl: centaurService.getBaseUrl(),
      lastUpdated: nowIso,
      lastAttemptedAt: nowIso,
      cacheTtlSeconds: centaurService.getCacheTtlSeconds(),
      rateLimitRemaining: null,
      marketStatus: '24/7 Continuous Markets',
      notice: hasCentaurKey
        ? 'DEMO PREVIEW: Displaying clearly labelled synthetic records by explicit user selection.'
        : 'DEMO PREVIEW: Displaying clearly labelled synthetic records because CENTAUR_API_KEY is not configured.',
      isStale: false,
    };
    return buildExposureSnapshot({
      timeframe,
      mode: 'demo_preview',
      apiStatus,
      endpointsQueried: ['Synthetic Demonstration Scenario'],
      sectors: EXPLICIT_SECTORS,
      ...demo,
    });
  }

  // If CENTAUR_API_KEY is configured, always retrieve live Centaur API data
  if (hasCentaurKey) {
    try {
      const bundle = await centaurService.fetchSnapshotBundle(timeframe, forceRefresh);
      const normalized = normalizeCentaurBundle(bundle);
      const apiStatus: ApiConnectionStatus = {
        mode: 'live_centaur',
        connectionState: 'CONNECTED',
        connected: true,
        credentialsConfigured: true,
        provider: 'Centaur Trading Intelligence API v2',
        baseUrl: centaurService.getBaseUrl(),
        lastUpdated: bundle.retrievedAt,
        lastAttemptedAt: nowIso,
        cacheTtlSeconds: centaurService.getCacheTtlSeconds(),
        rateLimitRemaining: bundle.rateLimitRemaining,
        marketStatus: '24/7 Continuous Markets',
        notice: `Connected to ${centaurService.getBaseUrl()} (${bundle.endpointsQueried.join(', ')}).`,
        isStale: false,
      };
      return buildExposureSnapshot({
        timeframe,
        mode: 'live_centaur',
        apiStatus,
        endpointsQueried: bundle.endpointsQueried,
        ...normalized,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Centaur API request failed';
      const statusCode = err instanceof CentaurApiError ? err.statusCode : null;

      // Retain last successfully retrieved live snapshot as STALE if available
      const retained = centaurService.getLastKnownGood(timeframe);
      if (retained) {
        const normalized = normalizeCentaurBundle(retained);
        const apiStatus: ApiConnectionStatus = {
          mode: 'stale_centaur',
          connectionState: 'STALE',
          connected: false,
          credentialsConfigured: true,
          provider: 'Centaur Trading Intelligence API v2 (Stale Cache)',
          baseUrl: centaurService.getBaseUrl(),
          lastUpdated: retained.retrievedAt,
          lastAttemptedAt: nowIso,
          cacheTtlSeconds: centaurService.getCacheTtlSeconds(),
          rateLimitRemaining: retained.rateLimitRemaining,
          marketStatus: '24/7 Continuous Markets',
          notice: `Latest Centaur sync failed (${message}). Retaining last verified live snapshot from ${retained.retrievedAt}.`,
          errorCode: statusCode,
          isStale: true,
        };
        return buildExposureSnapshot({
          timeframe,
          mode: 'stale_centaur',
          apiStatus,
          endpointsQueried: retained.endpointsQueried,
          ...normalized,
        });
      }

      // No prior live snapshot exists: return honest DISCONNECTED state with zero fabricated figures
      const apiStatus: ApiConnectionStatus = {
        mode: 'disconnected',
        connectionState: 'DISCONNECTED',
        connected: false,
        credentialsConfigured: true,
        provider: 'Centaur Trading Intelligence API v2',
        baseUrl: centaurService.getBaseUrl(),
        lastUpdated: null,
        lastAttemptedAt: nowIso,
        cacheTtlSeconds: centaurService.getCacheTtlSeconds(),
        rateLimitRemaining: null,
        marketStatus: '24/7 Continuous Markets',
        notice: `Centaur API connection unavailable: ${message}`,
        errorCode: statusCode,
        isStale: false,
      };
      return buildExposureSnapshot({
        timeframe,
        mode: 'disconnected',
        apiStatus,
        endpointsQueried: [],
        sectors: EXPLICIT_SECTORS,
        assets: [],
        traders: [],
        positions: [],
        events: [],
      });
    }
  }

  // Credentials not configured: honest DISCONNECTED state (never silently substitute fake data)
  const apiStatus: ApiConnectionStatus = {
    mode: 'disconnected',
    connectionState: 'DISCONNECTED',
    connected: false,
    credentialsConfigured: false,
    provider: 'Centaur Trading Intelligence API v2',
    baseUrl: centaurService.getBaseUrl(),
    lastUpdated: null,
    lastAttemptedAt: nowIso,
    cacheTtlSeconds: centaurService.getCacheTtlSeconds(),
    rateLimitRemaining: null,
    marketStatus: '24/7 Continuous Markets',
    notice:
      'CENTAUR_API_KEY is not configured in server secrets. Configure CENTAUR_API_KEY in Settings > Secrets to stream live Centaur v2 data.',
    isStale: false,
  };

  return buildExposureSnapshot({
    timeframe,
    mode: 'disconnected',
    apiStatus,
    endpointsQueried: [],
    sectors: EXPLICIT_SECTORS,
    assets: [],
    traders: [],
    positions: [],
    events: [],
  });
}

export function getHealthPayload() {
  return {
    ok: true,
    centaurConfigured: centaurService.isConfigured(),
    centaurBaseUrl: centaurService.getBaseUrl(),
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
  const forceRefresh = params.refresh === '1' || params.refresh === 'true' || params.refresh === true;
  const allowDemo = params.demo === '1' || params.demo === 'true' || params.demo === true;
  return resolveSnapshot(timeframe, forceRefresh, allowDemo);
}

export async function postRefreshPayload(params: {
  timeframe?: unknown;
  demo?: unknown;
}) {
  const timeframe = parseTimeframe(params.timeframe);
  const allowDemo = params.demo === true || params.demo === '1' || params.demo === 'true';
  centaurService.clearCache();
  return resolveSnapshot(timeframe, true, allowDemo);
}

export async function getSearchPayload(params: {
  q?: unknown;
  timeframe?: unknown;
  demo?: unknown;
}) {
  const q = String(params.q || '').trim().toLowerCase();
  const timeframe = parseTimeframe(params.timeframe);
  const allowDemo = params.demo === '1' || params.demo === 'true' || params.demo === true;
  const snapshot = await resolveSnapshot(timeframe, false, allowDemo);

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
  const allowDemo = body?.demo === true || body?.demo === '1' || body?.demo === 'true';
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

  const snapshot = await resolveSnapshot(timeframe, false, allowDemo);
  if (snapshot.apiStatus.mode === 'disconnected') {
    return {
      status: 503,
      body: {
        error: 'Cannot generate grounded AI risk interpretation while disconnected from Centaur API.',
      },
    };
  }

  const explanation = await generateGroundedRiskExplanation({
    snapshot,
    category,
    focusAsset,
    focusTrader,
    findingId,
  });

  return { status: 200, body: explanation };
}
