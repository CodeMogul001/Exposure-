import type {
  ApiConnectionStatus,
  Asset,
  AssetConcentrationSummary,
  CrowdingMetric,
  DataAuditMetadata,
  DataMode,
  DataProvenance,
  ExposureEvent,
  ExposureGraphData,
  ExposureShiftSeriesPoint,
  ExposureSnapshot,
  GraphLink,
  GraphNode,
  Position,
  RiskFinding,
  SectorFactor,
  SharedExposureCluster,
  SummaryMetricCard,
  Timeframe,
  Trader,
} from '../src/types/exposure.ts';

interface AnalyticsInput {
  timeframe: Timeframe;
  mode: DataMode;
  apiStatus: ApiConnectionStatus;
  endpointsQueried: string[];
  sectors: SectorFactor[];
  assets: Asset[];
  traders: Trader[];
  positions: Position[];
  events: ExposureEvent[];
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function getCrowdingCategory(score: number): CrowdingMetric['category'] {
  if (score >= 75) return 'Highly Concentrated';
  if (score >= 50) return 'Elevated';
  if (score >= 25) return 'Moderate';
  return 'Low';
}

export function buildExposureSnapshot(input: AnalyticsInput): ExposureSnapshot {
  const {
    timeframe,
    mode,
    apiStatus,
    endpointsQueried,
    sectors,
    assets,
    traders,
    positions,
    events,
  } = input;

  const isDisconnected = mode === 'disconnected';
  const provenanceFact: DataProvenance =
    mode === 'demo_preview' ? 'demo_synthetic' : 'api_fact';
  const provenanceCalc: DataProvenance =
    mode === 'demo_preview' ? 'demo_synthetic' : 'platform_calculated';

  const openPositions = positions.filter((p) => p.status === 'open');
  const traderMap = new Map(traders.map((t) => [t.id, t]));
  const activeTraderIds = new Set(openPositions.map((p) => p.traderId));
  const totalActiveTraders = Math.max(activeTraderIds.size, 1);

  // 1. Crowding Calculation Engine (Transparent 0-100 model)
  const crowding: CrowdingMetric[] = assets
    .map((asset): CrowdingMetric | null => {
      const assetOpen = openPositions.filter((p) => p.assetId === asset.id);
      if (assetOpen.length === 0) return null;

      const uniqueTradersMap = new Map<string, Position>();
      for (const pos of assetOpen) {
        uniqueTradersMap.set(pos.traderId, pos);
      }
      const uniqueList = Array.from(uniqueTradersMap.values());
      const longTraders = uniqueList.filter((p) => p.direction === 'long').length;
      const shortTraders = uniqueList.filter((p) => p.direction === 'short').length;
      const totalContributors = uniqueList.length;

      const longPct = Math.round((longTraders / totalContributors) * 100);
      const shortPct = 100 - longPct;

      const participationRatio = totalContributors / totalActiveTraders;
      const traderParticipation = Math.round(clamp(participationRatio * 42, 4, 25));

      const agreementRatio =
        totalContributors >= 2
          ? Math.abs(longTraders - shortTraders) / totalContributors
          : 0;
      const directionalAgreement = Math.round(agreementRatio * 30);

      const withWeights = uniqueList.filter((p) => p.notionalWeightUsd !== null);
      const unavailableComponents: string[] = [];
      let relativeWeight: number | null = null;
      if (withWeights.length >= Math.ceil(totalContributors * 0.5)) {
        const assetWeight = withWeights.reduce((acc, p) => acc + (p.notionalWeightUsd ?? 0), 0);
        const totalKnownWeight = openPositions.reduce(
          (acc, p) => acc + (p.notionalWeightUsd ?? 0),
          0,
        );
        const share = totalKnownWeight > 0 ? assetWeight / totalKnownWeight : 0;
        relativeWeight = Math.round(clamp(share * 85, 2, 20));
      } else {
        unavailableComponents.push(
          'Relative position size omitted: fewer than 50% of source records disclose notional USD weight.',
        );
      }

      const topRankedCount = uniqueList.filter((p) => {
        const tr = traderMap.get(p.traderId);
        return tr?.rank !== null && tr?.rank !== undefined && tr.rank <= 5;
      }).length;
      const topTraderConcentration = Math.round(clamp((topRankedCount / 5) * 15, 0, 15));

      const recentAdds = events.filter(
        (e) =>
          e.assetId === asset.id &&
          (e.actionType === 'OPEN' || e.actionType === 'INCREASE'),
      ).length;
      const recentReductions = events.filter(
        (e) =>
          e.assetId === asset.id &&
          (e.actionType === 'REDUCE' || e.actionType === 'CLOSE' || e.actionType === 'REVERSAL'),
      ).length;
      const historicalShift = Math.round(
        clamp((recentAdds - recentReductions * 0.5) * 3.5 + 3, 0, 10),
      );

      let rawScore =
        traderParticipation +
        directionalAgreement +
        topTraderConcentration +
        historicalShift +
        (relativeWeight ?? 0);
      if (relativeWeight === null) {
        rawScore = Math.round((rawScore / 80) * 100);
      }
      // Single-trader exposure cannot constitute multi-trader crowding
      const score = totalContributors < 2 ? clamp(Math.min(rawScore, 24), 0, 24) : clamp(rawScore, 0, 100);
      const category = getCrowdingCategory(score);

      const crowdDirection: CrowdingMetric['crowdDirection'] =
        longPct >= 62 ? 'Long' : shortPct >= 62 ? 'Short' : 'Balanced';

      const scoreChangeWindow =
        recentAdds > 0 || recentReductions > 0
          ? Math.round((recentAdds - recentReductions) * 4.5)
          : null;

      const contributingTraders = uniqueList
        .map((p) => {
          const tr = traderMap.get(p.traderId);
          return {
            traderId: p.traderId,
            handle: p.traderHandle,
            direction: p.direction,
            rank: tr?.rank ?? null,
            notionalWeightUsd: p.notionalWeightUsd,
          };
        })
        .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));

      let alertMessage: string | null = null;
      if (totalContributors >= 2 && score >= 70 && crowdDirection !== 'Balanced') {
        alertMessage = `${asset.symbol} ${crowdDirection.toLowerCase()} positioning is concentrated among tracked traders (${longTraders}L / ${shortTraders}S).`;
      } else if (totalContributors >= 2 && score >= 50 && crowdDirection !== 'Balanced') {
        alertMessage = `${asset.symbol} shows elevated ${crowdDirection.toLowerCase()} directional alignment across ${totalContributors} active traders.`;
      }

      return {
        assetId: asset.id,
        assetSymbol: asset.symbol,
        assetName: asset.name,
        sectorName: asset.sectorName,
        score,
        category,
        crowdDirection,
        activeTraders: totalContributors,
        longTraders,
        shortTraders,
        longPct,
        shortPct,
        scoreChangeWindow,
        components: {
          traderParticipation,
          directionalAgreement,
          relativeWeight,
          topTraderConcentration,
          historicalShift,
        },
        unavailableComponents,
        contributingTraders,
        alertMessage,
        methodologyNote:
          'Weighted composite of cohort participation (25%), directional skew (30%), disclosed relative size (20%, normalized if undisclosed), top-ranked trader concentration (15%), and recent lifecycle additions (10%). High trader count alone never triggers an elevated score without directional consensus.',
        provenance: provenanceCalc,
      };
    })
    .filter((x): x is CrowdingMetric => x !== null)
    .sort((a, b) => b.score - a.score);

  // 2. Top Concentrated Assets & Largest Exposure Changes
  const assetSummaries: AssetConcentrationSummary[] = assets
    .map((asset): AssetConcentrationSummary => {
      const assetOpen = openPositions.filter((p) => p.assetId === asset.id);
      const uniqueTraderCount = new Set(assetOpen.map((p) => p.traderId)).size;
      const longPositions = assetOpen.filter((p) => p.direction === 'long').length;
      const shortPositions = assetOpen.filter((p) => p.direction === 'short').length;
      const knownNotional = assetOpen.filter((p) => p.notionalWeightUsd !== null);
      const aggregateExposureUsd =
        knownNotional.length > 0
          ? knownNotional.reduce((acc, p) => acc + (p.notionalWeightUsd ?? 0), 0)
          : null;
      const crowd = crowding.find((c) => c.assetId === asset.id);
      const assetEvents = events.filter((e) => e.assetId === asset.id);
      const netFlowEvents = assetEvents.reduce((acc, e) => {
        if (e.actionType === 'OPEN' || e.actionType === 'INCREASE') return acc + 1;
        if (e.actionType === 'CLOSE' || e.actionType === 'REDUCE') return acc - 1;
        return acc;
      }, 0);

      const exposureChangePct =
        assetOpen.length > 0 && assetEvents.length > 0
          ? Math.round((netFlowEvents / Math.max(assetOpen.length, 2)) * 28 * 10) / 10
          : assetEvents.length > 0
            ? -100
            : null;

      return {
        assetId: asset.id,
        symbol: asset.symbol,
        name: asset.name,
        sectorName: asset.sectorName,
        activePositions: assetOpen.length,
        uniqueTraders: uniqueTraderCount,
        longPositions,
        shortPositions,
        aggregateExposureUsd,
        crowdingScore: crowd?.score ?? 0,
        exposureChangePct,
        provenance: provenanceCalc,
      };
    })
    .filter((a) => a.activePositions > 0 || a.exposureChangePct !== null);

  const topConcentratedAssets = [...assetSummaries]
    .sort((a, b) => {
      if (b.crowdingScore !== a.crowdingScore) return b.crowdingScore - a.crowdingScore;
      return b.activePositions - a.activePositions;
    })
    .slice(0, 6);

  const largestExposureChanges = [...assetSummaries]
    .filter((a) => a.exposureChangePct !== null && a.exposureChangePct !== 0)
    .sort((a, b) => Math.abs(b.exposureChangePct ?? 0) - Math.abs(a.exposureChangePct ?? 0))
    .slice(0, 6);

  // 3. Exposure Graph & Hidden Shared Factor Clusters
  const graph = buildExposureGraph(sectors, assets, traders, openPositions, crowding, mode);

  // 4. Exposure Shift Time-Series
  const shiftSeries = buildShiftSeries(timeframe, openPositions, positions, events, mode);

  // 5. Risk Intelligence Engine (6 categories)
  const riskFindings = isDisconnected
    ? []
    : buildRiskFindings(
        timeframe,
        traders,
        assets,
        openPositions,
        events,
        crowding,
        graph.sharedClusters,
      );

  // 6. Summary Cards (5 cards) — strictly display "Data unavailable" when no connection or insufficient data
  const avgCrowding =
    crowding.length > 0
      ? Math.round(crowding.reduce((s, c) => s + c.score, 0) / crowding.length)
      : null;
  const crowdedAssetsCount = crowding.filter((c) => c.score >= 60).length;
  const majorShiftsCount = events.filter((e) => e.significanceScore >= 75).length;

  const summaryCards: SummaryMetricCard[] = isDisconnected
    ? [
        {
          id: 'active-positions',
          label: 'Active Tracked Positions',
          value: 'Data unavailable',
          numericValue: null,
          changePct: null,
          changeLabel: 'Awaiting live Centaur feed',
          description: 'Counts open trader positions from /v2/positions and /v2/events.',
          methodology: 'Count of retrieved positions with open status after applying close events.',
          recordsAnalyzed: 0,
          unavailableReason: apiStatus.notice,
          sparkline: [],
          provenance: 'api_fact',
          tone: 'neutral',
        },
        {
          id: 'unique-traders',
          label: 'Unique Traders',
          value: 'Data unavailable',
          numericValue: null,
          changePct: null,
          changeLabel: 'Awaiting live Centaur feed',
          description: 'Unique trader handles across active positions and events.',
          methodology: 'Distinct trader IDs present in retrieved Centaur datasets.',
          recordsAnalyzed: 0,
          unavailableReason: apiStatus.notice,
          sparkline: [],
          provenance: 'api_fact',
          tone: 'neutral',
        },
        {
          id: 'concentration-score',
          label: 'Concentration Score',
          value: 'Data unavailable',
          numericValue: null,
          changePct: null,
          changeLabel: 'Requires active position data',
          description: 'Composite crowding and shared-factor intensity (0–100).',
          methodology: 'Mean asset crowding score weighted across participation and directional agreement.',
          recordsAnalyzed: 0,
          unavailableReason: apiStatus.notice,
          sparkline: [],
          provenance: 'platform_calculated',
          tone: 'neutral',
        },
        {
          id: 'crowded-assets',
          label: 'Crowded Assets',
          value: 'Data unavailable',
          numericValue: null,
          changePct: null,
          changeLabel: 'Score ≥ 60 threshold',
          description: 'Assets exhibiting elevated directional alignment.',
          methodology: 'Count of monitored assets with calculated crowding score ≥ 60.',
          recordsAnalyzed: 0,
          unavailableReason: apiStatus.notice,
          sparkline: [],
          provenance: 'platform_calculated',
          tone: 'neutral',
        },
        {
          id: 'major-shifts',
          label: 'Major Exposure Shifts',
          value: 'Data unavailable',
          numericValue: null,
          changePct: null,
          changeLabel: `${timeframe} window`,
          description: 'Significant openings, additions, reductions, or reversals.',
          methodology: 'Lifecycle events retrieved from GET /v2/events exceeding significance threshold.',
          recordsAnalyzed: 0,
          unavailableReason: apiStatus.notice,
          sparkline: [],
          provenance: 'api_fact',
          tone: 'neutral',
        },
      ]
    : [
        {
          id: 'active-positions',
          label: 'Active Tracked Positions',
          value: String(openPositions.length),
          numericValue: openPositions.length,
          changePct:
            shiftSeries.length >= 2 &&
            shiftSeries[0].longExposureCount + shiftSeries[0].shortExposureCount > 0
              ? Math.round(
                  ((shiftSeries[shiftSeries.length - 1].longExposureCount +
                    shiftSeries[shiftSeries.length - 1].shortExposureCount -
                    (shiftSeries[0].longExposureCount + shiftSeries[0].shortExposureCount)) /
                    (shiftSeries[0].longExposureCount + shiftSeries[0].shortExposureCount)) *
                    1000,
                ) / 10
              : null,
          changeLabel: `vs start of ${timeframe}`,
          description: `${openPositions.filter((p) => p.direction === 'long').length} long · ${openPositions.filter((p) => p.direction === 'short').length} short open books`,
          methodology: 'Count of open position records reconciled with close lifecycle events.',
          recordsAnalyzed: positions.length,
          sparkline: shiftSeries.map((pt) => pt.longExposureCount + pt.shortExposureCount),
          provenance: provenanceFact,
          tone: 'blue',
        },
        {
          id: 'unique-traders',
          label: 'Unique Traders',
          value: String(activeTraderIds.size || traders.length),
          numericValue: activeTraderIds.size || traders.length,
          changePct: null,
          changeLabel: `${traders.length} total in cohort`,
          description: `Active across ${new Set(openPositions.map((p) => p.assetSymbol)).size} distinct assets`,
          methodology: 'Distinct trader IDs with open positions or lifecycle events in window.',
          recordsAnalyzed: traders.length,
          sparkline: shiftSeries.map((pt) => pt.activeTraders),
          provenance: provenanceFact,
          tone: 'neutral',
        },
        {
          id: 'concentration-score',
          label: 'Concentration Score',
          value: avgCrowding !== null ? `${avgCrowding}/100` : 'Data unavailable',
          numericValue: avgCrowding,
          changePct: crowding[0]?.scoreChangeWindow ?? null,
          changeLabel: crowding[0]
            ? `Peak ${crowding[0].assetSymbol} (${crowding[0].score}/100)`
            : 'Insufficient open positions',
          description: 'Composite crowding & shared-factor intensity',
          methodology: 'Mean crowding score across active assets (participation + agreement + concentration + shift).',
          recordsAnalyzed: crowding.length,
          unavailableReason:
            avgCrowding === null ? 'No open positions available to score concentration.' : undefined,
          sparkline: crowding.slice(0, 8).reverse().map((c) => c.score),
          provenance: provenanceCalc,
          tone: avgCrowding !== null && avgCrowding >= 65 ? 'amber' : 'emerald',
        },
        {
          id: 'crowded-assets',
          label: 'Crowded Assets',
          value: crowding.length > 0 ? String(crowdedAssetsCount) : 'Data unavailable',
          numericValue: crowding.length > 0 ? crowdedAssetsCount : null,
          changePct: null,
          changeLabel: 'Score ≥ 60 threshold',
          description:
            crowdedAssetsCount > 0
              ? `${crowding.filter((c) => c.score >= 60).map((c) => c.assetSymbol).slice(0, 3).join(', ')} elevated`
              : 'No assets above crowding threshold',
          methodology: 'Count of active assets whose calculated crowding score reaches 60 or higher.',
          recordsAnalyzed: assets.length,
          sparkline: crowding.slice(0, 7).map((c) => c.score),
          provenance: provenanceCalc,
          tone: crowdedAssetsCount >= 3 ? 'red' : 'amber',
        },
        {
          id: 'major-shifts',
          label: 'Major Exposure Shifts',
          value: String(majorShiftsCount),
          numericValue: majorShiftsCount,
          changePct: null,
          changeLabel: `${events.length} total lifecycle events`,
          description: `${events.filter((e) => e.actionType === 'REVERSAL' || e.actionType === 'CLOSE').length} closures or reversals detected`,
          methodology: 'Count of Centaur lifecycle events (OPEN, INCREASE, REDUCE, CLOSE, REVERSAL) in timeframe.',
          recordsAnalyzed: events.length,
          sparkline: shiftSeries.map((pt) => pt.openings + pt.increases + pt.closures),
          provenance: provenanceFact,
          tone: 'blue',
        },
      ];

  const dataLimitations: string[] = [
    mode === 'demo_preview'
      ? 'Demonstration Preview active: displaying synthetic records structured identically to Centaur v2 schemas.'
      : mode === 'disconnected'
        ? 'Live Centaur API disconnected: no active dataset is loaded until CENTAUR_API_KEY is configured and reachable.'
        : mode === 'stale_centaur'
          ? 'Stale Cache active: latest Centaur API refresh failed; displaying last successfully retrieved records.'
          : 'Live Centaur API active: data derives from public trader disclosures indexed by Centaur v2 endpoints.',
    'Notional USD exposure is shown strictly where disclosed in source records; undisclosed weights appear as "Data unavailable".',
    'Sector and factor linkages derive from EXPOSURE’s explicit factor mapping catalog rather than raw ticker similarity.',
  ];

  const audit: DataAuditMetadata = {
    source: apiStatus.provider,
    lastSuccessfulSync: apiStatus.lastUpdated,
    recordsAnalyzed: {
      events: events.length,
      positions: positions.length,
      traders: traders.length,
      assets: assets.length,
    },
    endpointsQueried,
    rawFactsVsCalculatedNote:
      'Raw Centaur Facts include event actions, timestamps, trader handles, asset symbols, and entry prices. Platform-Calculated Analytics include crowding scores, factor overlap clusters, exposure change percentages, and risk findings.',
    limitations: dataLimitations,
  };

  return {
    timeframe,
    apiStatus,
    audit,
    summaryCards,
    sectors,
    assets,
    traders,
    positions,
    events,
    crowding,
    topConcentratedAssets,
    largestExposureChanges,
    graph,
    shiftSeries,
    riskFindings,
    dataLimitations,
  };
}

function buildExposureGraph(
  sectors: SectorFactor[],
  assets: Asset[],
  traders: Trader[],
  openPositions: Position[],
  crowding: CrowdingMetric[],
  mode: DataMode,
): ExposureGraphData {
  const provenance: DataProvenance =
    mode === 'demo_preview' ? 'demo_synthetic' : 'platform_calculated';
  const nodes: GraphNode[] = [];
  const links: GraphLink[] = [];

  const crowdingByAsset = new Map(crowding.map((c) => [c.assetId, c]));
  const activeAssets = assets.filter((a) => openPositions.some((p) => p.assetId === a.id));
  const activeTraders = traders.filter((t) => openPositions.some((p) => p.traderId === t.id));
  const activeSectors = sectors.filter((s) =>
    activeAssets.some((a) => a.sectorId === s.id || a.factorIds.includes(s.id)),
  );

  for (const sector of activeSectors) {
    const sectorAssets = activeAssets.filter(
      (a) => a.sectorId === sector.id || a.factorIds.includes(sector.id),
    );
    const sectorPositions = openPositions.filter((p) =>
      sectorAssets.some((a) => a.id === p.assetId),
    );
    const longs = sectorPositions.filter((p) => p.direction === 'long').length;

    nodes.push({
      id: sector.id,
      kind: 'sector',
      label: sector.sector,
      sublabel: sector.name,
      sectorId: sector.id,
      sectorName: sector.sector,
      magnitude: Math.max(sectorPositions.length * 1.4, 3),
      longRatio: sectorPositions.length > 0 ? longs / sectorPositions.length : 0.5,
      positionCount: sectorPositions.length,
      provenance,
    });
  }

  for (const asset of activeAssets) {
    const assetPos = openPositions.filter((p) => p.assetId === asset.id);
    const longs = assetPos.filter((p) => p.direction === 'long').length;
    const crowd = crowdingByAsset.get(asset.id);
    nodes.push({
      id: asset.id,
      kind: 'asset',
      label: asset.symbol,
      sublabel: asset.name,
      sectorId: asset.sectorId,
      sectorName: asset.sectorName,
      magnitude: Math.max(assetPos.length * 1.3, 2),
      longRatio: assetPos.length > 0 ? longs / assetPos.length : 0.5,
      positionCount: assetPos.length,
      crowdingScore: crowd?.score,
      provenance,
    });

    for (const fId of asset.factorIds) {
      if (activeSectors.some((s) => s.id === fId)) {
        links.push({
          id: `link-factor-${asset.id}-${fId}`,
          source: asset.id,
          target: fId,
          kind: fId === asset.sectorId ? 'sector_membership' : 'shared_factor',
          weight: fId === asset.sectorId ? 2 : 1,
          label: fId === asset.sectorId ? 'Primary Sector' : 'Secondary Factor',
          provenance,
        });
      }
    }
  }

  for (const trader of activeTraders) {
    const trPos = openPositions.filter((p) => p.traderId === trader.id);
    const longs = trPos.filter((p) => p.direction === 'long').length;
    nodes.push({
      id: trader.id,
      kind: 'trader',
      label: trader.handle,
      sublabel: trader.focusStyle,
      magnitude: Math.max(trPos.length * 1.1, 1.5),
      longRatio: trPos.length > 0 ? longs / trPos.length : 0.5,
      positionCount: trPos.length,
      provenance,
    });
  }

  for (const pos of openPositions) {
    links.push({
      id: `link-pos-${pos.id}`,
      source: pos.traderId,
      target: pos.assetId,
      kind: 'position',
      direction: pos.direction,
      weight: pos.notionalWeightUsd ? Math.max(1, Math.log10(pos.notionalWeightUsd) - 4) : 1.5,
      label: `${pos.direction.toUpperCase()} ${pos.assetSymbol}`,
      provenance,
    });
  }

  const sharedClusters: SharedExposureCluster[] = activeSectors
    .map((sector) => {
      const factorAssets = activeAssets.filter(
        (a) => a.sectorId === sector.id || a.factorIds.includes(sector.id),
      );
      const factorPos = openPositions.filter((p) =>
        factorAssets.some((a) => a.id === p.assetId),
      );
      const traderIds = Array.from(new Set(factorPos.map((p) => p.traderId)));
      const tradersHandles = traderIds.map((id) => traders.find((t) => t.id === id)?.handle ?? id);
      const longs = factorPos.filter((p) => p.direction === 'long').length;
      const shorts = factorPos.length - longs;
      const agreementPct =
        factorPos.length > 0
          ? Math.round((Math.max(longs, shorts) / factorPos.length) * 100)
          : 0;
      const netDirection: SharedExposureCluster['netDirection'] =
        longs > shorts && agreementPct >= 60
          ? 'Long'
          : shorts > longs && agreementPct >= 60
            ? 'Short'
            : 'Mixed';

      const assetList = factorAssets.map((a) => a.symbol);
      return {
        factorId: sector.id,
        factorName: sector.name,
        sector: sector.sector,
        assets: assetList,
        traderCount: traderIds.length,
        traders: tradersHandles,
        netDirection,
        directionalAgreementPct: agreementPct,
        explanation: `${traderIds.length} tracked traders hold positions across ${assetList.length} assets (${assetList.join(', ')}) tied to ${sector.name}, with ${agreementPct}% ${netDirection.toLowerCase()} directional alignment.`,
      };
    })
    .filter((c) => c.assets.length >= 2 && c.traderCount >= 2)
    .sort((a, b) => b.traderCount - a.traderCount);

  return { nodes, links, sharedClusters };
}

function buildShiftSeries(
  timeframe: Timeframe,
  openPositions: Position[],
  allPositions: Position[],
  events: ExposureEvent[],
  mode: DataMode,
): ExposureShiftSeriesPoint[] {
  if (mode === 'disconnected' || (allPositions.length === 0 && events.length === 0)) {
    return [];
  }

  const provenance: DataProvenance =
    mode === 'demo_preview' ? 'demo_synthetic' : 'platform_calculated';

  const bucketConfig: Record<
    Timeframe,
    { count: number; stepMs: number; format: (d: Date) => string }
  > = {
    '1H': { count: 12, stepMs: 5 * 60 * 1000, format: (d) => d.toISOString().slice(11, 16) },
    '4H': { count: 12, stepMs: 20 * 60 * 1000, format: (d) => d.toISOString().slice(11, 16) },
    '24H': { count: 12, stepMs: 2 * 3600 * 1000, format: (d) => `${d.toISOString().slice(11, 13)}:00` },
    '7D': { count: 14, stepMs: 12 * 3600 * 1000, format: (d) => d.toISOString().slice(5, 10) },
    '30D': { count: 15, stepMs: 2 * 24 * 3600 * 1000, format: (d) => d.toISOString().slice(5, 10) },
  };

  const cfg = bucketConfig[timeframe];
  const now = Date.now();
  const points: ExposureShiftSeriesPoint[] = [];

  for (let i = cfg.count - 1; i >= 0; i--) {
    const bucketEnd = now - i * cfg.stepMs;
    const bucketStart = bucketEnd - cfg.stepMs;
    const labelDate = new Date(bucketEnd);

    const activeAtT = allPositions.filter((p) => {
      const entry = new Date(p.entryTimestamp).getTime();
      const closed = p.closedTimestamp ? new Date(p.closedTimestamp).getTime() : Infinity;
      return entry <= bucketEnd && closed > bucketEnd;
    });

    const effective = activeAtT.length > 0 ? activeAtT : i === 0 ? openPositions : [];
    const longs = effective.filter((p) => p.direction === 'long');
    const shorts = effective.filter((p) => p.direction === 'short');

    const longNotional = longs.some((p) => p.notionalWeightUsd !== null)
      ? longs.reduce((s, p) => s + (p.notionalWeightUsd ?? 0), 0)
      : null;
    const shortNotional = shorts.some((p) => p.notionalWeightUsd !== null)
      ? shorts.reduce((s, p) => s + (p.notionalWeightUsd ?? 0), 0)
      : null;

    const bucketEvents = events.filter((e) => {
      const t = new Date(e.timestamp).getTime();
      return t > bucketStart && t <= bucketEnd;
    });

    points.push({
      timestamp: labelDate.toISOString(),
      label: cfg.format(labelDate),
      longExposureCount: longs.length,
      shortExposureCount: shorts.length,
      netDirectionalCount: longs.length - shorts.length,
      longNotionalUsd: longNotional,
      shortNotionalUsd: shortNotional,
      activeTraders: new Set(effective.map((p) => p.traderId)).size,
      openings: bucketEvents.filter((e) => e.actionType === 'OPEN').length,
      increases: bucketEvents.filter((e) => e.actionType === 'INCREASE').length,
      reductions: bucketEvents.filter((e) => e.actionType === 'REDUCE').length,
      closures: bucketEvents.filter(
        (e) => e.actionType === 'CLOSE' || e.actionType === 'REVERSAL',
      ).length,
      provenance,
    });
  }

  return points;
}

function buildRiskFindings(
  timeframe: Timeframe,
  traders: Trader[],
  assets: Asset[],
  openPositions: Position[],
  events: ExposureEvent[],
  crowding: CrowdingMetric[],
  sharedClusters: SharedExposureCluster[],
): RiskFinding[] {
  const findings: RiskFinding[] = [];

  const topCrowd = crowding[0];
  if (topCrowd) {
    findings.push({
      id: 'risk-directional-crowding',
      category: 'Directional Crowding',
      severity: topCrowd.score >= 75 ? 'critical' : topCrowd.score >= 50 ? 'elevated' : 'moderate',
      title: `${topCrowd.assetSymbol} ${topCrowd.crowdDirection} Crowding Reaches ${topCrowd.score}/100`,
      summary: `${topCrowd.longTraders} long vs ${topCrowd.shortTraders} short among ${topCrowd.activeTraders} tracked traders (${topCrowd.longPct}% long). High directional consensus increases air-pocket risk if momentum stalls.`,
      supportingData: [
        { label: 'Crowding Score', value: `${topCrowd.score}/100 (${topCrowd.category})`, provenance: 'platform_calculated' },
        { label: 'Directional Split', value: `${topCrowd.longTraders} Long / ${topCrowd.shortTraders} Short`, provenance: topCrowd.provenance },
        { label: 'Participation', value: `${topCrowd.activeTraders} tracked traders`, provenance: topCrowd.provenance },
      ],
      relevantTraders: topCrowd.contributingTraders.map((t) => t.handle),
      relevantAssets: [topCrowd.assetSymbol],
      timeframe,
      confidenceLevel: topCrowd.unavailableComponents.length === 0 ? 'High' : 'Moderate',
      limitations:
        topCrowd.unavailableComponents[0] ||
        'Crowding scores measure tracked cohort alignment, not total market open interest.',
      evidenceView: 'crowding',
      evidenceTargetId: topCrowd.assetId,
    });
  }

  const topShared = sharedClusters.find((c) => c.assets.length >= 3) ?? sharedClusters[0];
  if (topShared) {
    findings.push({
      id: 'risk-shared-exposure',
      category: 'Shared Market Exposure',
      severity: topShared.directionalAgreementPct >= 80 ? 'elevated' : 'moderate',
      title: `Hidden Factor Overlap in ${topShared.factorName}`,
      summary: `${topShared.traderCount} traders hold positions across ${topShared.assets.join(', ')}, with ${topShared.directionalAgreementPct}% sharing ${topShared.netDirection.toLowerCase()} sensitivity to ${topShared.factorName}.`,
      supportingData: [
        { label: 'Linked Assets', value: topShared.assets.join(', '), provenance: 'platform_calculated' },
        { label: 'Active Traders', value: `${topShared.traderCount} traders`, provenance: 'platform_calculated' },
        { label: 'Factor Alignment', value: `${topShared.directionalAgreementPct}% ${topShared.netDirection}`, provenance: 'platform_calculated' },
      ],
      relevantTraders: topShared.traders,
      relevantAssets: topShared.assets,
      timeframe,
      confidenceLevel: 'High',
      limitations: 'Factor linkages reflect EXPOSURE’s explicit sector mapping layer; correlation regimes can shift.',
      evidenceView: 'graph',
      evidenceTargetId: topShared.factorId,
    });
  }

  const secondaryCluster = sharedClusters[1];
  if (secondaryCluster) {
    findings.push({
      id: 'risk-sector-exposure',
      category: 'Sector Exposure',
      severity: 'elevated',
      title: `Concentrated Sector Exposure in ${secondaryCluster.sector}`,
      summary: `Positions across ${secondaryCluster.assets.join(', ')} cluster around ${secondaryCluster.factorName} with ${secondaryCluster.directionalAgreementPct}% directional agreement.`,
      supportingData: [
        { label: 'Sector Cluster', value: secondaryCluster.sector, provenance: 'platform_calculated' },
        { label: 'Constituent Assets', value: secondaryCluster.assets.join(', '), provenance: 'platform_calculated' },
        { label: 'Net Alignment', value: `${secondaryCluster.directionalAgreementPct}% ${secondaryCluster.netDirection}`, provenance: 'platform_calculated' },
      ],
      relevantTraders: secondaryCluster.traders,
      relevantAssets: secondaryCluster.assets,
      timeframe,
      confidenceLevel: 'Moderate',
      limitations: 'Narrative sector beta is volatile and can decouple during idiosyncratic protocol events.',
      evidenceView: 'graph',
      evidenceTargetId: secondaryCluster.factorId,
    });
  }

  const traderCounts = new Map<string, number>();
  for (const p of openPositions) {
    traderCounts.set(p.traderId, (traderCounts.get(p.traderId) ?? 0) + 1);
  }
  const top3Traders = [...traders]
    .filter((t) => (traderCounts.get(t.id) ?? 0) > 0)
    .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
    .slice(0, 3);
  const top3PosCount = top3Traders.reduce((s, t) => s + (traderCounts.get(t.id) ?? 0), 0);
  const dependencyPct =
    openPositions.length > 0 ? Math.round((top3PosCount / openPositions.length) * 100) : 0;

  if (top3Traders.length > 0) {
    findings.push({
      id: 'risk-trader-dependency',
      category: 'Trader Dependency',
      severity: dependencyPct >= 40 ? 'elevated' : 'moderate',
      title: `Top-3 Tracked Traders Account for ${dependencyPct}% of Open Positions`,
      summary: `${top3Traders.map((t) => t.handle).join(', ')} represent ${top3PosCount} of ${openPositions.length} active tracked positions.`,
      supportingData: [
        { label: 'Top-3 Share', value: `${dependencyPct}% (${top3PosCount}/${openPositions.length})`, provenance: 'platform_calculated' },
        { label: 'Key Contributors', value: top3Traders.map((t) => t.handle).join(', '), provenance: top3Traders[0].provenance },
      ],
      relevantTraders: top3Traders.map((t) => t.handle),
      relevantAssets: Array.from(
        new Set(
          openPositions
            .filter((p) => top3Traders.some((t) => t.id === p.traderId))
            .map((p) => p.assetSymbol),
        ),
      ),
      timeframe,
      confidenceLevel: 'High',
      limitations: 'Position counts reflect active tracked exposures; un-disclosed off-platform hedges are unobservable.',
      evidenceView: 'traders',
      evidenceTargetId: top3Traders[0].id,
    });
  }

  const reversals = events.filter(
    (e) => e.actionType === 'REVERSAL' || e.actionType === 'CLOSE',
  );
  if (reversals.length > 0) {
    const lead = reversals[0];
    findings.push({
      id: 'risk-position-reversal',
      category: 'Position Reversal',
      severity: reversals.some((r) => r.actionType === 'REVERSAL') ? 'elevated' : 'moderate',
      title: `${lead.assetSymbol} Directional Shift & Closure Activity`,
      summary: `${reversals.length} closure or reversal events recorded in the active window, led by ${lead.traderHandle} (${lead.actionType} ${lead.direction.toUpperCase()} ${lead.assetSymbol}).`,
      supportingData: [
        { label: 'Reversal / Close Events', value: `${reversals.length} events`, provenance: lead.provenance },
        { label: 'Primary Actor', value: lead.traderHandle, provenance: lead.provenance },
        { label: 'Target Asset', value: lead.assetSymbol, provenance: lead.provenance },
      ],
      relevantTraders: Array.from(new Set(reversals.map((r) => r.traderHandle))),
      relevantAssets: Array.from(new Set(reversals.map((r) => r.assetSymbol))),
      timeframe,
      confidenceLevel: 'Moderate',
      limitations: 'Social-signal reporting may reflect delayed disclosures when flagged.',
      evidenceView: 'shifts',
      evidenceTargetId: lead.id,
    });
  }

  const top2Assets = crowding.slice(0, 2);
  const top2PosCount = openPositions.filter((p) =>
    top2Assets.some((a) => a.assetId === p.assetId),
  ).length;
  const top2Share =
    openPositions.length > 0 ? Math.round((top2PosCount / openPositions.length) * 100) : 0;

  if (top2Assets.length > 0) {
    findings.push({
      id: 'risk-concentration',
      category: 'Concentration Risk',
      severity: top2Share >= 45 ? 'elevated' : 'moderate',
      title: `Top Two Assets Hold ${top2Share}% of Total Tracked Positions`,
      summary: `${top2Assets.map((a) => a.assetSymbol).join(' & ')} absorb ${top2PosCount} of ${openPositions.length} open positions across ${assets.length} monitored assets.`,
      supportingData: [
        { label: 'Top-2 Concentration', value: `${top2Share}% of open book`, provenance: 'platform_calculated' },
        { label: 'Primary Assets', value: top2Assets.map((a) => `${a.assetSymbol} (${a.activeTraders} traders)`).join(' · '), provenance: 'platform_calculated' },
      ],
      relevantTraders: Array.from(
        new Set(top2Assets.flatMap((a) => a.contributingTraders.map((t) => t.handle))),
      ).slice(0, 6),
      relevantAssets: top2Assets.map((a) => a.assetSymbol),
      timeframe,
      confidenceLevel: 'High',
      limitations: 'Position count concentration does not equate to aggregate market capitalization weighting.',
      evidenceView: 'graph',
      evidenceTargetId: top2Assets[0].assetId,
    });
  }

  return findings;
}
