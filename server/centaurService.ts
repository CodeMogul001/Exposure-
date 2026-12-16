import type { Timeframe } from '../src/types/exposure.ts';

/**
 * Official Centaur Trading Intelligence API v2 Service
 * Default Base URL: https://api.centaur.io/v2
 * Auth Header: x-api-key
 */

export interface CentaurEnvelope<T> {
  success: boolean;
  data: T;
  meta?: {
    hasMore?: boolean;
    nextCursor?: string | null;
    serverTime?: string;
    appliedTimeRange?: {
      startTime?: string;
      endTime?: string;
    };
  };
  requestId?: string;
}

export interface CentaurRawEvent {
  id?: string | number;
  eventId?: string | number;
  eventType?: string;
  kind?: string;
  action?: string;
  actionType?: string;
  type?: string;
  timeOfEvent?: string;
  timestamp?: string;
  createdAt?: string;
  positionId?: string | number;
  messageId?: string | number | null;
  traderId?: string | number;
  traderRef?: string;
  traderHandle?: string;
  trader?: {
    id?: string | number;
    handle?: string;
    name?: string;
    platform?: string;
  };
  assetId?: string | number;
  assetRef?: string;
  assetSymbol?: string;
  asset?: {
    id?: string | number;
    symbol?: string;
    ticker?: string;
    name?: string;
  };
  direction?: 'long' | 'short' | string;
  side?: 'long' | 'short' | string;
  price?: number | null;
  notionalUsd?: number | null;
  sizeDeltaUsd?: number | null;
  platform?: string;
  source?: {
    platform?: string;
    url?: string;
    timestamp?: string;
    excerpt?: string;
    content?: string;
  };
  sourceUrl?: string | null;
  content?: string | null;
  excerpt?: string | null;
  implied?: boolean;
  late?: boolean;
  retrospective?: boolean;
  flags?: string[];
}

export interface CentaurFeedItem {
  postId: string;
  trader: {
    id: string | number;
    name?: string;
    handle: string;
  };
  source: {
    platform: 'TELEGRAM' | 'X' | string;
    url?: string;
    timestamp: string;
  };
  content?: string;
  events: Array<{
    type: string;
    direction: 'long' | 'short';
    asset: {
      id: number | string;
      symbol: string;
      name?: string;
    };
    price?: number | null;
    timestamp: string;
    implied?: boolean;
    late?: boolean;
  }>;
}

export interface CentaurPositionItem {
  positionId?: string | number;
  id?: string | number;
  traderId: string | number;
  traderHandle?: string;
  traderRef?: string;
  assetId?: string | number;
  assetRef?: string;
  asset?: {
    id?: number | string;
    symbol?: string;
    ticker?: string;
    name?: string;
  };
  direction: 'long' | 'short';
  status: 'open' | 'closed';
  entry?: {
    price?: number | null;
    timestamp?: string;
  };
  entryPrice?: number | null;
  entryTimestamp?: string;
  closedAt?: string | null;
  returns?: {
    '1d'?: number | null;
    '7d'?: number | null;
    '30d'?: number | null;
  };
  pnl?: number | null;
  notionalUsd?: number | null;
  sourceUrl?: string | null;
  implied?: boolean;
}

export interface CentaurTraderStatItem {
  traderId?: string | number;
  id?: string | number;
  name?: string;
  handle?: string;
  slug?: string;
  platform?: 'X' | 'TELEGRAM' | 'MULTI' | string;
  rank?: number | null;
  metrics?: {
    winRate?: number | null;
    averageRoi?: number | null;
    sharpeRatio?: number | null;
    totalTrades?: number | null;
  };
}

export interface CentaurAssetItem {
  id?: string | number;
  assetId?: string | number;
  symbol?: string;
  ticker?: string;
  slug?: string;
  name?: string;
}

export interface CentaurRawBundle {
  events: CentaurRawEvent[];
  positions: CentaurPositionItem[];
  feed: CentaurFeedItem[];
  traderStats: CentaurTraderStatItem[];
  assetsCatalog: CentaurAssetItem[];
  endpointsQueried: string[];
  serverTime: string;
  retrievedAt: string;
  rateLimitRemaining: number | null;
}

export class CentaurApiError extends Error {
  public readonly statusCode: number | null;
  public readonly isAuthError: boolean;
  public readonly isRateLimit: boolean;

  constructor(message: string, statusCode: number | null = null) {
    super(message);
    this.name = 'CentaurApiError';
    this.statusCode = statusCode;
    this.isAuthError = statusCode === 401 || statusCode === 403;
    this.isRateLimit = statusCode === 429;
  }
}

interface CacheEntry {
  expiresAt: number;
  bundle: CentaurRawBundle;
}

const DEFAULT_BASE_URL = 'https://api.centaur.io/v2';
const CACHE_TTL_MS = 25_000;

function computeStartTimeIso(timeframe: Timeframe): string {
  const hoursByTf: Record<Timeframe, number> = {
    '1H': 2,
    '4H': 6,
    '24H': 24,
    '7D': 168,
    '30D': 720,
  };
  return new Date(Date.now() - hoursByTf[timeframe] * 3600 * 1000).toISOString();
}

export class CentaurApiService {
  private cache = new Map<string, CacheEntry>();
  private lastKnownGood = new Map<string, CentaurRawBundle>();
  private inFlight = new Map<string, Promise<CentaurRawBundle>>();
  private catalogCache: {
    expiresAt: number;
    traders: CentaurTraderStatItem[];
    assets: CentaurAssetItem[];
  } | null = null;
  private rateLimitResetAt = 0;

  public isConfigured(): boolean {
    const key = process.env.CENTAUR_API_KEY?.trim();
    return Boolean(key && key.length > 0);
  }

  public getBaseUrl(): string {
    const rawEnv = process.env.CENTAUR_API_BASE_URL?.trim() || '';
    if (!rawEnv) return DEFAULT_BASE_URL;

    const urlMatch = rawEnv.match(/https?:\/\/[^\s'"]+/i);
    const candidate = urlMatch ? urlMatch[0] : rawEnv;
    try {
      const parsed = new URL(candidate);
      const v2Idx = parsed.pathname.indexOf('/v2');
      if (v2Idx >= 0) {
        const prefix = parsed.pathname.slice(0, v2Idx + 3);
        return `${parsed.origin}${prefix}`.replace(/\/+$/, '');
      }
      const cleanPath = parsed.pathname.replace(/\/+$/, '');
      return `${parsed.origin}${cleanPath}/v2`.replace(/\/+$/, '');
    } catch {
      return DEFAULT_BASE_URL;
    }
  }

  public getCacheTtlSeconds(): number {
    return Math.round(CACHE_TTL_MS / 1000);
  }

  public getLastKnownGood(timeframe: Timeframe): CentaurRawBundle | null {
    return this.lastKnownGood.get(timeframe) ?? this.lastKnownGood.get('24H') ?? null;
  }

  private validateEnvelope<T>(json: unknown, endpoint: string): CentaurEnvelope<T> {
    if (!json || typeof json !== 'object') {
      throw new CentaurApiError(`Invalid JSON response from Centaur ${endpoint}`);
    }
    const obj = json as Record<string, unknown>;
    if (obj.success === false) {
      const errMsg =
        typeof obj.error === 'string'
          ? obj.error
          : typeof obj.message === 'string'
            ? obj.message
            : `Centaur API returned success=false on ${endpoint}`;
      throw new CentaurApiError(errMsg);
    }
    if (!('data' in obj)) {
      throw new CentaurApiError(`Missing data envelope in Centaur response from ${endpoint}`);
    }
    return json as CentaurEnvelope<T>;
  }

  private async requestWithRetry<T>(
    endpointPath: string,
    params: Record<string, string | number | undefined> = {},
    retries = 2,
  ): Promise<{ payload: CentaurEnvelope<T>; rateLimitRemaining: number | null }> {
    const apiKey = process.env.CENTAUR_API_KEY?.trim();
    if (!apiKey) {
      throw new CentaurApiError('CENTAUR_API_KEY is not configured in server secrets.', 401);
    }

    if (Date.now() < this.rateLimitResetAt) {
      throw new CentaurApiError(
        'Centaur API rate limit cooldown active. Retaining previous snapshot.',
        429,
      );
    }

    const cleanPath = endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`;
    const url = new URL(`${this.getBaseUrl()}${cleanPath}`);
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '') {
        url.searchParams.set(k, String(v));
      }
    }

    let lastError: CentaurApiError | null = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const res = await fetch(url.toString(), {
          method: 'GET',
          headers: {
            'x-api-key': apiKey,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(10_000),
        });

        const rlHeader = res.headers.get('x-ratelimit-remaining');
        const rateLimitRemaining =
          rlHeader !== null && Number.isFinite(Number(rlHeader)) ? Number(rlHeader) : null;

        if (res.status === 429) {
          const retryAfterSec = Math.min(Number(res.headers.get('retry-after') || '5'), 30);
          this.rateLimitResetAt = Date.now() + retryAfterSec * 1000;
          if (attempt < retries && retryAfterSec <= 4) {
            await new Promise((r) => setTimeout(r, retryAfterSec * 1000));
            continue;
          }
          throw new CentaurApiError(
            `Centaur API rate limit reached (HTTP 429). Retry in ${retryAfterSec}s.`,
            429,
          );
        }

        if (res.status === 401 || res.status === 403) {
          throw new CentaurApiError(
            `Centaur authentication failed (HTTP ${res.status}). Check CENTAUR_API_KEY.`,
            res.status,
          );
        }

        if (!res.ok) {
          const text = await res.text().catch(() => '');
          const err = new CentaurApiError(
            `Centaur API HTTP ${res.status} on ${cleanPath}: ${text.slice(0, 140)}`,
            res.status,
          );
          if (res.status >= 500 && attempt < retries) {
            lastError = err;
            await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
            continue;
          }
          throw err;
        }

        const rawJson = await res.json();
        const envelope = this.validateEnvelope<T>(rawJson, cleanPath);

        return { payload: envelope, rateLimitRemaining };
      } catch (err) {
        if (err instanceof CentaurApiError) {
          lastError = err;
          if (err.isAuthError || err.isRateLimit) throw err;
        } else {
          lastError = new CentaurApiError(
            err instanceof Error ? err.message : 'Network error calling Centaur API',
            null,
          );
        }
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
        }
      }
    }

    throw lastError ?? new CentaurApiError('Centaur API request failed');
  }

  private async fetchPaginated<T>(
    endpointPath: string,
    query: Record<string, string | number | undefined> = {},
    maxPages = 3,
  ): Promise<{ items: T[]; serverTime: string; rateLimitRemaining: number | null }> {
    const items: T[] = [];
    let cursor: string | undefined = undefined;
    let serverTime = new Date().toISOString();
    let rateLimitRemaining: number | null = null;

    type PaginatedData =
      | T[]
      | {
          results: T[];
          meta?: { hasMore?: boolean; nextCursor?: string | null; serverTime?: string };
        };

    for (let page = 0; page < maxPages; page++) {
      const res: { payload: CentaurEnvelope<PaginatedData>; rateLimitRemaining: number | null } =
        await this.requestWithRetry<PaginatedData>(endpointPath, {
          ...query,
          cursor,
        });

      const { payload, rateLimitRemaining: rl } = res;
      if (rl !== null) rateLimitRemaining = rl;

      const rawData = payload.data;
      let pageItems: T[] = [];
      let nextCursor: string | null | undefined = payload.meta?.nextCursor;
      let hasMore = Boolean(payload.meta?.hasMore);

      if (Array.isArray(rawData)) {
        pageItems = rawData;
      } else if (rawData && typeof rawData === 'object' && Array.isArray(rawData.results)) {
        pageItems = rawData.results;
        nextCursor = rawData.meta?.nextCursor ?? nextCursor;
        hasMore = Boolean(rawData.meta?.hasMore ?? hasMore);
        if (rawData.meta?.serverTime) serverTime = rawData.meta.serverTime;
      }

      if (payload.meta?.serverTime) {
        serverTime = payload.meta.serverTime;
      }

      items.push(...pageItems);

      if (!hasMore || !nextCursor) {
        break;
      }
      cursor = nextCursor;
    }

    return { items, serverTime, rateLimitRemaining };
  }

  public async fetchSnapshotBundle(
    timeframe: Timeframe,
    forceRefresh = false,
  ): Promise<CentaurRawBundle> {
    const cacheKey = `snapshot:${timeframe}`;
    const cached = this.cache.get(cacheKey);
    if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
      return cached.bundle;
    }

    const existingFlight = this.inFlight.get(cacheKey);
    if (existingFlight) {
      return existingFlight;
    }

    const flightPromise = this.executeBundleFetch(timeframe, cacheKey).finally(() => {
      this.inFlight.delete(cacheKey);
    });
    this.inFlight.set(cacheKey, flightPromise);
    return flightPromise;
  }

  private async executeBundleFetch(
    timeframe: Timeframe,
    cacheKey: string,
  ): Promise<CentaurRawBundle> {
    const startTime = computeStartTimeIso(timeframe);
    const catalogValid = this.catalogCache && this.catalogCache.expiresAt > Date.now();

    const [eventsRes, positionsRes, openRes, feedRes, statsRes, tradersRes, assetsRes] =
      await Promise.allSettled([
        this.fetchPaginated<CentaurRawEvent>('/events', { limit: 50, startTime }, 3),
        this.fetchPaginated<CentaurPositionItem>('/positions', { limit: 50 }, 3),
        this.fetchPaginated<CentaurPositionItem>('/positions/open', { limit: 50 }, 2),
        this.fetchPaginated<CentaurFeedItem>('/feed', { limit: 30 }, 2),
        this.fetchPaginated<CentaurTraderStatItem>('/traders/stats', { limit: 50 }, 2),
        catalogValid
          ? Promise.resolve({
              items: this.catalogCache!.traders,
              serverTime: new Date().toISOString(),
              rateLimitRemaining: null,
            })
          : this.fetchPaginated<CentaurTraderStatItem>('/traders', { limit: 100 }, 12),
        catalogValid
          ? Promise.resolve({
              items: this.catalogCache!.assets,
              serverTime: new Date().toISOString(),
              rateLimitRemaining: null,
            })
          : this.fetchPaginated<CentaurAssetItem>('/assets', { limit: 200 }, 12),
      ]);

    if (!catalogValid && (tradersRes.status === 'fulfilled' || assetsRes.status === 'fulfilled')) {
      this.catalogCache = {
        expiresAt: Date.now() + 10 * 60_000,
        traders: tradersRes.status === 'fulfilled' ? tradersRes.value.items : [],
        assets: assetsRes.status === 'fulfilled' ? assetsRes.value.items : [],
      };
    }

    // Check if an auth error or rate limit occurred on primary endpoints
    const primaryResults = [eventsRes, positionsRes, openRes, feedRes];
    for (const r of primaryResults) {
      if (r.status === 'rejected' && r.reason instanceof CentaurApiError) {
        if (r.reason.isAuthError || r.reason.isRateLimit) {
          throw r.reason;
        }
      }
    }

    if (
      eventsRes.status === 'rejected' &&
      positionsRes.status === 'rejected' &&
      openRes.status === 'rejected' &&
      feedRes.status === 'rejected'
    ) {
      const reason = eventsRes.reason;
      if (reason instanceof CentaurApiError) throw reason;
      throw new CentaurApiError(
        reason instanceof Error ? reason.message : 'Unable to connect to Centaur v2 endpoints',
      );
    }

    const endpointsQueried: string[] = [];
    if (eventsRes.status === 'fulfilled') endpointsQueried.push('GET /v2/events');
    if (positionsRes.status === 'fulfilled') endpointsQueried.push('GET /v2/positions');
    if (openRes.status === 'fulfilled') endpointsQueried.push('GET /v2/positions/open');
    if (feedRes.status === 'fulfilled') endpointsQueried.push('GET /v2/feed');
    if (statsRes.status === 'fulfilled') endpointsQueried.push('GET /v2/traders/stats');
    if (tradersRes.status === 'fulfilled') endpointsQueried.push('GET /v2/traders');
    if (assetsRes.status === 'fulfilled') endpointsQueried.push('GET /v2/assets');

    const positionMap = new Map<string, CentaurPositionItem>();
    if (positionsRes.status === 'fulfilled') {
      for (const p of positionsRes.value.items) {
        const pid = String(p.positionId ?? p.id ?? '');
        if (pid) positionMap.set(pid, p);
      }
    }
    if (openRes.status === 'fulfilled') {
      for (const p of openRes.value.items) {
        const pid = String(p.positionId ?? p.id ?? '');
        if (pid) positionMap.set(pid, { ...p, status: 'open' });
      }
    }

    const traderStatsMerged = new Map<string, CentaurTraderStatItem>();
    if (tradersRes.status === 'fulfilled') {
      for (const t of tradersRes.value.items) {
        const tid = String(t.traderId ?? t.id ?? '');
        if (tid) traderStatsMerged.set(tid, t);
      }
    }
    if (statsRes.status === 'fulfilled') {
      for (const t of statsRes.value.items) {
        const tid = String(t.traderId ?? t.id ?? '');
        if (tid) {
          traderStatsMerged.set(tid, {
            ...traderStatsMerged.get(tid),
            ...t,
          });
        }
      }
    }

    const retrievedAt = new Date().toISOString();
    const serverTime =
      (eventsRes.status === 'fulfilled' && eventsRes.value.serverTime) ||
      (positionsRes.status === 'fulfilled' && positionsRes.value.serverTime) ||
      retrievedAt;

    const rateLimitRemaining =
      (eventsRes.status === 'fulfilled' ? eventsRes.value.rateLimitRemaining : null) ??
      (positionsRes.status === 'fulfilled' ? positionsRes.value.rateLimitRemaining : null) ??
      (feedRes.status === 'fulfilled' ? feedRes.value.rateLimitRemaining : null) ??
      null;

    const bundle: CentaurRawBundle = {
      events: eventsRes.status === 'fulfilled' ? eventsRes.value.items : [],
      positions: Array.from(positionMap.values()),
      feed: feedRes.status === 'fulfilled' ? feedRes.value.items : [],
      traderStats: Array.from(traderStatsMerged.values()),
      assetsCatalog: assetsRes.status === 'fulfilled' ? assetsRes.value.items : [],
      endpointsQueried,
      serverTime,
      retrievedAt,
      rateLimitRemaining,
    };

    this.cache.set(cacheKey, {
      bundle,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });
    this.lastKnownGood.set(timeframe, bundle);

    return bundle;
  }

  public clearCache(): void {
    this.cache.clear();
  }
}

export const centaurService = new CentaurApiService();
