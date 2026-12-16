import type {
  Asset,
  ExposureEvent,
  Position,
  SectorFactor,
  Trader,
} from '../src/types/exposure.ts';
import type { CentaurRawBundle, CentaurRawEvent } from './centaurService.ts';
import { ASSET_SECTOR_CATALOG, EXPLICIT_SECTORS } from './demoDataset.ts';

export const FALLBACK_SECTOR: SectorFactor = {
  id: 'factor-unclassified',
  name: 'Idiosyncratic / Unmapped Factor',
  sector: 'Unclassified',
  description:
    'Assets not yet assigned to an explicit sector-factor bucket. EXPOSURE does not assume correlation without an explicit mapping.',
  macroDriver: 'Asset-specific catalysts and orderflow',
  historicalCorrelationNote: 'Insufficient explicit factor mapping; treated independently.',
};

function mapEventActionType(raw: CentaurRawEvent): {
  actionType: ExposureEvent['actionType'];
  rawEventType: string;
} {
  const rawType = String(
    raw.kind || raw.actionType || raw.action || raw.eventType || raw.type || 'open',
  ).trim();
  const normalized = rawType.toLowerCase();

  if (normalized.includes('revers') || normalized.includes('flip')) {
    return { actionType: 'REVERSAL', rawEventType: rawType };
  }
  if (normalized.includes('close') || normalized.includes('exit') || normalized.includes('flat')) {
    return { actionType: 'CLOSE', rawEventType: rawType };
  }
  if (
    normalized.includes('increas') ||
    normalized.includes('add') ||
    normalized.includes('scale_up')
  ) {
    return { actionType: 'INCREASE', rawEventType: rawType };
  }
  if (
    normalized.includes('decreas') ||
    normalized.includes('reduc') ||
    normalized.includes('trim')
  ) {
    return { actionType: 'REDUCE', rawEventType: rawType };
  }
  return { actionType: 'OPEN', rawEventType: rawType };
}

function mapDirection(rawDir?: string): 'long' | 'short' {
  const d = String(rawDir || 'long').toLowerCase();
  return d.includes('short') || d === 'sell' ? 'short' : 'long';
}

export function normalizeCentaurBundle(bundle: CentaurRawBundle): {
  sectors: SectorFactor[];
  assets: Asset[];
  traders: Trader[];
  positions: Position[];
  events: ExposureEvent[];
} {
  const sectors: SectorFactor[] = [...EXPLICIT_SECTORS];
  let hasUnclassified = false;

  const sectorMap = new Map(EXPLICIT_SECTORS.map((s) => [s.id, s]));
  const assetMap = new Map<string, Asset>();
  const assetIdLookup = new Map<string, { symbol: string; name?: string }>();
  const traderMap = new Map<string, Trader>();

  // Pre-seed asset ID lookup from /v2/assets catalog
  for (const a of bundle.assetsCatalog) {
    const id = a.id ?? a.assetId;
    const symbol = (a.symbol || a.ticker || a.slug || '').toUpperCase().trim();
    if (id !== undefined && symbol) {
      assetIdLookup.set(String(id), { symbol, name: a.name });
    }
  }

  const ensureAsset = (
    symbolRaw?: string,
    nameRaw?: string,
    idRaw?: string | number,
  ): Asset => {
    const catalogLookup =
      idRaw !== undefined ? assetIdLookup.get(String(idRaw)) : undefined;
    const symbol = (
      symbolRaw ||
      catalogLookup?.symbol ||
      (idRaw !== undefined ? `ASSET_${idRaw}` : 'UNKNOWN')
    )
      .toUpperCase()
      .trim();

    const existing = assetMap.get(symbol);
    if (existing) return existing;

    const sectorCatalog = ASSET_SECTOR_CATALOG[symbol];
    const sector = sectorCatalog ? sectorMap.get(sectorCatalog.sectorId) : undefined;
    if (!sector) hasUnclassified = true;

    const asset: Asset = {
      id: idRaw !== undefined ? `asset-${idRaw}` : `asset-${symbol.toLowerCase()}`,
      symbol,
      name: nameRaw || catalogLookup?.name || sectorCatalog?.name || symbol,
      sectorId: sector ? sector.id : FALLBACK_SECTOR.id,
      sectorName: sector ? sector.sector : FALLBACK_SECTOR.sector,
      factorIds: sectorCatalog ? sectorCatalog.factorIds : [FALLBACK_SECTOR.id],
      priceUsd: null, // Centaur exposes event/entry prices, not continuous spot ticks
      priceChange24hPct: null,
      provenance: 'api_fact',
    };
    assetMap.set(symbol, asset);
    return asset;
  };

  const ensureTrader = (
    idRaw: string | number | undefined,
    handleRaw?: string,
    nameRaw?: string,
    platformRaw?: string,
  ): Trader => {
    const id = String(idRaw ?? handleRaw ?? 'unknown');
    const existing = traderMap.get(id);
    if (existing) {
      if (handleRaw && existing.handle.startsWith('@Trader_')) {
        const clean = handleRaw.startsWith('@') ? handleRaw : `@${handleRaw}`;
        existing.handle = clean;
      }
      if (nameRaw && existing.displayName.startsWith('Trader_')) {
        existing.displayName = nameRaw;
      }
      return existing;
    }

    const rawH = handleRaw || nameRaw || `Trader_${id}`;
    const handle = rawH.startsWith('@') ? rawH : `@${rawH}`;
    const platUpper = String(platformRaw || 'X').toUpperCase();
    const platform: Trader['platform'] =
      platUpper === 'TELEGRAM' ? 'TELEGRAM' : platUpper === 'MULTI' ? 'MULTI' : 'X';

    const created: Trader = {
      id,
      handle,
      displayName: nameRaw || handle.replace('@', ''),
      platform,
      rank: null,
      verified: true,
      winRatePct: null,
      avgRoiPct: null,
      sharpeRatio: null,
      totalTrades: null,
      focusStyle: 'Centaur Verified Signal Stream',
      provenance: 'api_fact',
    };
    traderMap.set(id, created);
    return created;
  };

  // 1. Hydrate traders from /v2/traders and /v2/traders/stats
  for (const stat of bundle.traderStats) {
    const tid = stat.traderId ?? stat.id;
    if (tid === undefined) continue;
    const tr = ensureTrader(tid, stat.handle ?? stat.slug, stat.name, stat.platform);
    tr.rank = stat.rank ?? tr.rank;
    tr.winRatePct = stat.metrics?.winRate ?? tr.winRatePct;
    tr.avgRoiPct = stat.metrics?.averageRoi ?? tr.avgRoiPct;
    tr.sharpeRatio = stat.metrics?.sharpeRatio ?? tr.sharpeRatio;
    tr.totalTrades = stat.metrics?.totalTrades ?? tr.totalTrades;
  }

  // 2. Hydrate positions from /v2/positions & /v2/positions/open
  const positionMap = new Map<string, Position>();
  for (const raw of bundle.positions) {
    const pid = String(raw.positionId ?? raw.id ?? '');
    if (!pid) continue;
    const trader = ensureTrader(raw.traderId, raw.traderHandle ?? raw.traderRef);
    const asset = ensureAsset(
      raw.asset?.symbol ?? raw.asset?.ticker ?? raw.assetRef,
      raw.asset?.name,
      raw.asset?.id ?? raw.assetId,
    );

    positionMap.set(pid, {
      id: pid,
      traderId: trader.id,
      traderHandle: trader.handle,
      assetId: asset.id,
      assetSymbol: asset.symbol,
      direction: mapDirection(raw.direction),
      status: raw.status === 'closed' ? 'closed' : 'open',
      entryPrice: raw.entry?.price ?? raw.entryPrice ?? null,
      entryTimestamp: raw.entry?.timestamp ?? raw.entryTimestamp ?? bundle.serverTime,
      closedTimestamp: raw.closedAt ?? null,
      notionalWeightUsd: raw.notionalUsd ?? null,
      return1dPct: raw.returns?.['1d'] ?? null,
      return7dPct: raw.returns?.['7d'] ?? null,
      return30dPct: raw.returns?.['30d'] ?? null,
      sourceUrl: raw.sourceUrl ?? null,
      impliedFlag: Boolean(raw.implied),
      provenance: 'api_fact',
    });
  }

  // 3. Normalize /v2/events (primary lifecycle stream)
  const events: ExposureEvent[] = [];
  const seenEventIds = new Set<string>();

  for (let i = 0; i < bundle.events.length; i++) {
    const raw = bundle.events[i];
    const eventId = String(raw.id ?? raw.eventId ?? `evt-${i}`);
    if (seenEventIds.has(eventId)) continue;
    seenEventIds.add(eventId);

    const trader = ensureTrader(
      raw.trader?.id ?? raw.traderId,
      raw.trader?.handle ?? raw.traderHandle ?? raw.traderRef,
      raw.trader?.name,
      raw.trader?.platform ?? raw.platform ?? raw.source?.platform,
    );

    const asset = ensureAsset(
      raw.asset?.symbol ?? raw.asset?.ticker ?? raw.assetSymbol ?? raw.assetRef,
      raw.asset?.name,
      raw.asset?.id ?? raw.assetId,
    );

    const { actionType, rawEventType } = mapEventActionType(raw);
    const direction = mapDirection(raw.direction ?? raw.side);
    const timestamp =
      raw.timeOfEvent ??
      raw.timestamp ??
      raw.source?.timestamp ??
      raw.createdAt ??
      bundle.serverTime;

    const flags = (raw.flags || []).map((f) => f.toLowerCase());
    const impliedFlag = Boolean(raw.implied || flags.includes('implied'));
    const lateFlag = Boolean(raw.late || flags.includes('late'));
    const retrospectiveFlag = Boolean(raw.retrospective || flags.includes('retrospective'));

    const positionId = String(raw.positionId ?? `${trader.id}-${asset.symbol}`);
    const platUpper = String(raw.platform ?? raw.source?.platform ?? trader.platform).toUpperCase();
    const platform: ExposureEvent['platform'] = platUpper === 'TELEGRAM' ? 'TELEGRAM' : 'X';

    const ev: ExposureEvent = {
      id: eventId,
      actionType,
      rawEventType,
      positionId,
      messageId: raw.messageId !== undefined && raw.messageId !== null ? String(raw.messageId) : null,
      traderId: trader.id,
      traderHandle: trader.handle,
      assetId: asset.id,
      assetSymbol: asset.symbol,
      direction,
      price: raw.price ?? null,
      sizeDeltaUsd: raw.sizeDeltaUsd ?? raw.notionalUsd ?? null,
      timestamp,
      platform,
      sourceUrl: raw.sourceUrl ?? raw.source?.url ?? null,
      rawExcerpt: raw.content ?? raw.excerpt ?? raw.source?.content ?? raw.source?.excerpt ?? null,
      impliedFlag,
      lateFlag,
      retrospectiveFlag,
      significanceScore:
        actionType === 'REVERSAL'
          ? 90
          : actionType === 'OPEN' || actionType === 'CLOSE'
            ? 82
            : 70,
      summary: `${actionType} ${direction.toUpperCase()} ${asset.symbol} by ${trader.handle}`,
      provenance: 'api_fact',
    };
    events.push(ev);

    // Reconcile/hydrate position state from live events if /positions omitted it or has older status
    const existingPos = positionMap.get(positionId);
    if (!existingPos) {
      if (actionType !== 'CLOSE') {
        positionMap.set(positionId, {
          id: positionId,
          traderId: trader.id,
          traderHandle: trader.handle,
          assetId: asset.id,
          assetSymbol: asset.symbol,
          direction,
          status: 'open',
          entryPrice: raw.price ?? null,
          entryTimestamp: timestamp,
          closedTimestamp: null,
          notionalWeightUsd: raw.notionalUsd ?? null,
          return1dPct: null,
          return7dPct: null,
          return30dPct: null,
          sourceUrl: ev.sourceUrl,
          impliedFlag,
          provenance: 'api_fact',
        });
      }
    } else if (
      actionType === 'CLOSE' &&
      existingPos.status === 'open' &&
      new Date(timestamp).getTime() >= new Date(existingPos.entryTimestamp).getTime()
    ) {
      existingPos.status = 'closed';
      existingPos.closedTimestamp = timestamp;
    }
  }

  // 4. Supplement with /v2/feed events if /events returned fewer items or lacked excerpts
  for (const post of bundle.feed) {
    const trader = ensureTrader(
      post.trader.id,
      post.trader.handle,
      post.trader.name,
      post.source.platform,
    );

    post.events.forEach((fev, idx) => {
      const feedId = `feed-${post.postId}-${idx}`;
      const asset = ensureAsset(fev.asset.symbol, fev.asset.name, fev.asset.id);
      const { actionType, rawEventType } = mapEventActionType({ type: fev.type });
      const direction = mapDirection(fev.direction);
      const ts = fev.timestamp || post.source.timestamp;

      // Avoid duplicating an event already returned from /v2/events at matching trader/asset/timestamp
      const duplicate = events.some(
        (existing) =>
          existing.traderId === trader.id &&
          existing.assetSymbol === asset.symbol &&
          Math.abs(new Date(existing.timestamp).getTime() - new Date(ts).getTime()) < 60_000,
      );
      if (duplicate) {
        const match = events.find(
          (existing) =>
            existing.traderId === trader.id &&
            existing.assetSymbol === asset.symbol &&
            Math.abs(new Date(existing.timestamp).getTime() - new Date(ts).getTime()) < 60_000,
        );
        if (match && !match.rawExcerpt && post.content) {
          match.rawExcerpt = post.content;
        }
        return;
      }

      events.push({
        id: feedId,
        actionType,
        rawEventType,
        positionId: `${post.postId}-${asset.symbol}`,
        messageId: post.postId,
        traderId: trader.id,
        traderHandle: trader.handle,
        assetId: asset.id,
        assetSymbol: asset.symbol,
        direction,
        price: fev.price ?? null,
        sizeDeltaUsd: null,
        timestamp: ts,
        platform: post.source.platform === 'TELEGRAM' ? 'TELEGRAM' : 'X',
        sourceUrl: post.source.url ?? null,
        rawExcerpt: post.content ?? null,
        impliedFlag: Boolean(fev.implied),
        lateFlag: Boolean(fev.late),
        significanceScore: actionType === 'CLOSE' || actionType === 'OPEN' ? 80 : 68,
        summary: `${actionType} ${direction.toUpperCase()} ${asset.symbol} by ${trader.handle}`,
        provenance: 'api_fact',
      });
    });
  }

  if (hasUnclassified) {
    sectors.push(FALLBACK_SECTOR);
  }

  const activeOrRankedTraderIds = new Set<string>();
  for (const pos of positionMap.values()) {
    activeOrRankedTraderIds.add(pos.traderId);
  }
  for (const ev of events) {
    activeOrRankedTraderIds.add(ev.traderId);
  }

  const relevantTraders = Array.from(traderMap.values()).filter(
    (t) =>
      activeOrRankedTraderIds.has(t.id) ||
      t.rank !== null ||
      t.winRatePct !== null ||
      t.avgRoiPct !== null,
  );

  return {
    sectors,
    assets: Array.from(assetMap.values()),
    traders: relevantTraders,
    positions: Array.from(positionMap.values()),
    events: events.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    ),
  };
}
