import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { centaurService } from './server/centaurService.ts';
import {
  getHealthPayload,
  getOverviewPayload,
  getSearchPayload,
  postRefreshPayload,
  postRiskExplainPayload,
} from './server/apiHandler.ts';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json(getHealthPayload());
  });

  app.get('/api/exposure/overview', async (req, res) => {
    try {
      const snapshot = await getOverviewPayload({
        timeframe: req.query.timeframe,
        refresh: req.query.refresh,
        demo: req.query.demo,
      });
      res.json(snapshot);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to build exposure snapshot';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/exposure/refresh', async (req, res) => {
    try {
      const snapshot = await postRefreshPayload({
        timeframe: req.body?.timeframe ?? req.query.timeframe,
        demo: req.body?.demo ?? req.query.demo,
      });
      res.json(snapshot);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Refresh failed';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/exposure/search', async (req, res) => {
    try {
      const results = await getSearchPayload({
        q: req.query.q,
        timeframe: req.query.timeframe,
        demo: req.query.demo,
      });
      res.json(results);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Search failed';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/risk/explain', async (req, res) => {
    try {
      const result = await postRiskExplainPayload(req.body ?? {});
      res.status(result.status).json(result.body);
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
