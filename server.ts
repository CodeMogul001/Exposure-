import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import type { ApiConnectionStatus, RiskCategory, Timeframe } from './src/types/exposure.ts';
import { CentaurApiError, centaurService } from './server/centaurService.ts';
import { buildDemoDataset, EXPLICIT_SECTORS } from './server/demoDataset.ts';
import { normalizeCentaurBundle } from './server/normalizer.ts';
import { buildExposureSnapshot } from './server/analyticsEngine.ts';
import { generateGroundedRiskExplanation } from './server/geminiRiskService.ts';

const VALID_TIMEFRAMES: Timeframe[] = ['1H', '4H', '24H', '7D', '30D'];
const VALID_CATEGORIES: RiskCategory[] = [
  'Concentration Risk',
  'Directional Crowding',
  'Shared Market Exposure',
  'Trader Dependency',
  'Position Reversal',
  'Sector Exposure',
];

function parseTimeframe(raw: unknown): Timeframe {
  const str = String(raw || '24H').toUpperCase() as Timeframe;
  return VALID_TIMEFRAMES.includes(str) ? str : '24H';
}

async function resolveSnapshot(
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      centaurConfigured: centaurService.isConfigured(),
      centaurBaseUrl: centaurService.getBaseUrl(),
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
      ),
    });
  });

  app.get('/api/exposure/overview', async (req, res) => {
    try {
      const timeframe = parseTimeframe(req.query.timeframe);
      const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
      const allowDemo = req.query.demo === '1' || req.query.demo === 'true';
      const snapshot = await resolveSnapshot(timeframe, forceRefresh, allowDemo);
      res.json(snapshot);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to build exposure snapshot';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/exposure/refresh', async (req, res) => {
    try {
      const timeframe = parseTimeframe(req.body?.timeframe ?? req.query.timeframe);
      const allowDemo = Boolean(req.body?.demo);
      centaurService.clearCache();
      const snapshot = await resolveSnapshot(timeframe, true, allowDemo);
      res.json(snapshot);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Refresh failed';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/exposure/search', async (req, res) => {
    try {
      const q = String(req.query.q || '').trim().toLowerCase();
      const timeframe = parseTimeframe(req.query.timeframe);
      const allowDemo = req.query.demo === '1' || req.query.demo === 'true';
      const snapshot = await resolveSnapshot(timeframe, false, allowDemo);

      if (!q) {
        return res.json({
          query: '',
          assets: [],
          traders: [],
          sectors: [],
          events: [],
        });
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

      res.json({
        query: q,
        assets: assets.slice(0, 8),
        traders: traders.slice(0, 8),
        sectors: sectors.slice(0, 6),
        events: events.slice(0, 8),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Search failed';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/risk/explain', async (req, res) => {
    try {
      const timeframe = parseTimeframe(req.body?.timeframe);
      const allowDemo = Boolean(req.body?.demo);
      const rawCategory = String(req.body?.category || 'Shared Market Exposure') as RiskCategory;
      const category = VALID_CATEGORIES.includes(rawCategory)
        ? rawCategory
        : 'Shared Market Exposure';
      const focusAsset =
        typeof req.body?.focusAsset === 'string' && req.body.focusAsset.trim()
          ? req.body.focusAsset.trim().slice(0, 20)
          : undefined;
      const focusTrader =
        typeof req.body?.focusTrader === 'string' && req.body.focusTrader.trim()
          ? req.body.focusTrader.trim().slice(0, 40)
          : undefined;
      const findingId =
        typeof req.body?.findingId === 'string' ? req.body.findingId.slice(0, 64) : undefined;

      const snapshot = await resolveSnapshot(timeframe, false, allowDemo);
      if (snapshot.apiStatus.mode === 'disconnected') {
        return res.status(503).json({
          error: 'Cannot generate grounded AI risk interpretation while disconnected from Centaur API.',
        });
      }

      const explanation = await generateGroundedRiskExplanation({
        snapshot,
        category,
        focusAsset,
        focusTrader,
        findingId,
      });

      res.json(explanation);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate AI explanation';
      const status = message.includes('not configured') ? 503 : 500;
      res.status(status).json({ error: message });
    }
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (res.headersSent) return next(err);
      if (req.path.startsWith('/api/')) {
        const message = err instanceof Error ? err.message : 'Internal API error';
        return res.status(500).json({ error: message });
      }
      return next(err);
    },
  );

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`EXPOSURE intelligence server listening on http://0.0.0.0:${port}`);
    if (centaurService.isConfigured()) {
      void centaurService.fetchSnapshotBundle('24H').catch(() => {});
    }
  });
}

startServer();
