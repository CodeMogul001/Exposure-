import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, GitCompare, Search, ShieldCheck, Users } from 'lucide-react';
import type { ExposureSnapshot, Trader } from '../types/exposure';
import {
  DATA_UNAVAILABLE,
  formatPct,
  formatPrice,
  formatRelativeTime,
  formatUsdCompact,
  provenanceLabel,
} from '../utils/formatters';
import { DataTransparencyBar } from '../components/DataTransparencyBar';

interface TradersViewProps {
  snapshot: ExposureSnapshot;
  selectedTraderId: string | null;
  onSelectTraderProfile: (traderId: string | null) => void;
  onSelectAsset: (assetId: string) => void;
}

export function TradersView({
  snapshot,
  selectedTraderId,
  onSelectTraderProfile,
  onSelectAsset,
}: TradersViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState<'ALL' | 'X' | 'TELEGRAM' | 'MULTI'>('ALL');
  const [compareIds, setCompareIds] = useState<string[]>(() =>
    snapshot.traders.slice(0, 2).map((t) => t.id),
  );
  const [compareMode, setCompareMode] = useState(false);

  // Keep compareIds valid across live refreshes
  useEffect(() => {
    const validIds = new Set(snapshot.traders.map((t) => t.id));
    setCompareIds((prev) => {
      const kept = prev.filter((id) => validIds.has(id));
      if (kept.length > 0 || snapshot.traders.length === 0) return kept;
      return snapshot.traders.slice(0, 2).map((t) => t.id);
    });
  }, [snapshot.traders]);

  const selectedTrader = selectedTraderId
    ? snapshot.traders.find((t) => t.id === selectedTraderId) ?? null
    : null;

  const filteredTraders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snapshot.traders.filter((t) => {
      if (platformFilter !== 'ALL' && t.platform !== platformFilter) return false;
      if (!q) return true;
      return (
        t.handle.toLowerCase().includes(q) ||
        t.displayName.toLowerCase().includes(q) ||
        t.focusStyle.toLowerCase().includes(q)
      );
    });
  }, [snapshot.traders, searchQuery, platformFilter]);

  const toggleCompare = (traderId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(traderId)) {
        return prev.filter((id) => id !== traderId);
      }
      if (prev.length >= 4) return [...prev.slice(1), traderId];
      return [...prev, traderId];
    });
  };

  // Individual Trader Profile View
  if (selectedTrader && !compareMode) {
    return (
      <TraderProfileDetail
        trader={selectedTrader}
        snapshot={snapshot}
        onBack={() => onSelectTraderProfile(null)}
        onSelectTrader={(id) => onSelectTraderProfile(id)}
        onSelectAsset={onSelectAsset}
        onStartCompare={(id) => {
          if (!compareIds.includes(id)) {
            setCompareIds((prev) => [id, ...prev.slice(0, 2)]);
          }
          setCompareMode(true);
        }}
      />
    );
  }

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h1 className="font-display text-2xl lg:text-[26px] font-medium tracking-tight text-[#F0F4F8] text-balance">
            Trader Intelligence
          </h1>
          <p className="text-[13.5px] text-[#8996A5]">
            Inspect verified trader books, lifecycle events, shared factor overlaps, and multi-trader directional alignment.
          </p>
        </div>

        <button
          type="button"
          disabled={snapshot.traders.length < 2}
          onClick={() => setCompareMode((v) => !v)}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-[10px] border text-xs font-medium transition-colors whitespace-nowrap self-start md:self-auto disabled:opacity-45 ${
            compareMode
              ? 'bg-[#17222E] border-[#65E6B2]/45 text-[#65E6B2]'
              : 'bg-[#111923] border-white/[0.08] text-[#F0F4F8] hover:border-white/[0.18]'
          }`}
        >
          <GitCompare className="h-4 w-4" />
          <span>
            {compareMode
              ? 'Back to Trader Directory'
              : `Compare Selected (${compareIds.length})`}
          </span>
        </button>
      </div>

      <DataTransparencyBar
        snapshot={snapshot}
        sectionTitle="Trader Directory & Overlap Analysis"
        methodology="Combines Centaur trader statistics (/traders/stats, /traders) with active open positions and lifecycle events (/events) to compute directional book skew and shared-factor overlap."
      />

      {snapshot.traders.length === 0 ? (
        <div className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-10 text-center space-y-2">
          <p className="font-mono text-sm text-[#F0F4F8]">{DATA_UNAVAILABLE}</p>
          <p className="text-xs text-[#8996A5] max-w-xl mx-auto">
            {snapshot.apiStatus.mode === 'disconnected'
              ? snapshot.apiStatus.notice
              : 'No tracked trader records were returned by Centaur API v2 in the selected timeframe.'}
          </p>
        </div>
      ) : compareMode ? (
        <TraderComparisonWorkbench
          snapshot={snapshot}
          compareIds={compareIds}
          onToggleTrader={toggleCompare}
          onSelectAsset={onSelectAsset}
          onOpenProfile={(id) => {
            setCompareMode(false);
            onSelectTraderProfile(id);
          }}
        />
      ) : (
        <>
          {/* Search & Platform Filters */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="h-4 w-4 text-[#596777] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by trader handle, name, or focus style..."
                className="w-full h-9 pl-9 pr-3 rounded-[10px] bg-[#111923] border border-white/[0.07] text-xs text-[#F0F4F8] placeholder-[#596777] focus:outline-none focus:border-[#65E6B2]"
              />
            </div>

            <div className="flex items-center p-1 rounded-[10px] bg-[#0D131B] border border-white/[0.07] self-start sm:self-auto">
              {(['ALL', 'X', 'TELEGRAM', 'MULTI'] as const).map((plat) => (
                <button
                  key={plat}
                  type="button"
                  onClick={() => setPlatformFilter(plat)}
                  className={`px-3 py-1 rounded-[7px] font-mono text-xs font-medium transition-colors ${
                    platformFilter === plat
                      ? 'bg-[#17222E] text-[#F0F4F8]'
                      : 'text-[#8996A5] hover:text-[#F0F4F8]'
                  }`}
                >
                  {plat}
                </button>
              ))}
            </div>
          </div>

          {/* Trader Table */}
          <div className="rounded-[16px] bg-[#111923] border border-white/[0.07] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.07] text-[11.5px] text-[#596777]">
                    <th className="py-3 px-4 font-medium">Compare</th>
                    <th className="py-3 px-4 font-medium">Trader</th>
                    <th className="py-3 px-3 font-medium">Source</th>
                    <th className="py-3 px-3 font-medium text-right">Win Rate</th>
                    <th className="py-3 px-3 font-medium text-right">Avg ROI</th>
                    <th className="py-3 px-3 font-medium text-right">Sharpe</th>
                    <th className="py-3 px-3 font-medium text-right">Active</th>
                    <th className="py-3 px-4 font-medium">Current Assets</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-xs">
                  {filteredTraders.map((trader) => {
                    const trOpen = snapshot.positions.filter(
                      (p) => p.traderId === trader.id && p.status === 'open',
                    );
                    const longs = trOpen.filter((p) => p.direction === 'long').length;
                    const shorts = trOpen.length - longs;
                    const isChecked = compareIds.includes(trader.id);

                    return (
                      <tr
                        key={trader.id}
                        className="hover:bg-[#17222E]/45 transition-colors"
                      >
                        <td className="py-3 px-4">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleCompare(trader.id)}
                            aria-label={`Select ${trader.handle} for comparison`}
                            className="h-4 w-4 accent-[#65E6B2] rounded cursor-pointer"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => onSelectTraderProfile(trader.id)}
                            className="text-left group"
                          >
                            <div className="flex items-center gap-1.5 font-mono font-medium text-[#F0F4F8] group-hover:text-[#65E6B2]">
                              <span>{trader.handle}</span>
                              {trader.verified && (
                                <ShieldCheck className="h-3.5 w-3.5 text-[#65B8FF]" />
                              )}
                            </div>
                            <div className="text-[11px] text-[#8996A5]">
                              {trader.rank ? `Rank #${trader.rank} · ` : ''}
                              {trader.focusStyle}
                            </div>
                          </button>
                        </td>
                        <td className="py-3 px-3 font-mono text-[#8996A5]">{trader.platform}</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[#F0F4F8]">
                          {formatPct(trader.winRatePct, false)}
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums ${
                            trader.avgRoiPct !== null ? 'text-[#65E6B2]' : 'text-[#596777]'
                          }`}
                        >
                          {formatPct(trader.avgRoiPct)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[#8996A5]">
                          {trader.sharpeRatio !== null
                            ? trader.sharpeRatio.toFixed(2)
                            : DATA_UNAVAILABLE}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          <span className="text-[#F0F4F8]">{trOpen.length}</span>
                          <span className="text-[#596777] ml-1.5">
                            ({longs}L/{shorts}S)
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap gap-1.5">
                            {trOpen.length === 0 ? (
                              <span className="text-[11px] text-[#596777]">No open positions</span>
                            ) : (
                              trOpen.slice(0, 4).map((p) => (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() => onSelectAsset(p.assetId)}
                                  className={`font-mono text-[11px] hover:underline ${
                                    p.direction === 'long' ? 'text-[#65E6B2]' : 'text-[#F16D79]'
                                  }`}
                                >
                                  {p.assetSymbol}
                                </button>
                              ))
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function TraderProfileDetail({
  trader,
  snapshot,
  onBack,
  onSelectTrader,
  onSelectAsset,
  onStartCompare,
}: {
  trader: Trader;
  snapshot: ExposureSnapshot;
  onBack: () => void;
  onSelectTrader: (id: string) => void;
  onSelectAsset: (id: string) => void;
  onStartCompare: (id: string) => void;
}) {
  const allPositions = snapshot.positions.filter((p) => p.traderId === trader.id);
  const openPositions = allPositions.filter((p) => p.status === 'open');
  const closedPositions = allPositions.filter((p) => p.status === 'closed');
  const events = snapshot.events.filter((e) => e.traderId === trader.id);

  const longs = openPositions.filter((p) => p.direction === 'long').length;
  const shorts = openPositions.length - longs;

  const traderFactors = new Set<string>();
  const sectorCounts = new Map<string, number>();
  for (const pos of openPositions) {
    const a = snapshot.assets.find((item) => item.id === pos.assetId);
    if (a) {
      a.factorIds.forEach((f) => traderFactors.add(f));
      sectorCounts.set(a.sectorName, (sectorCounts.get(a.sectorName) ?? 0) + 1);
    }
  }

  const sharedPeers = snapshot.traders.filter((peer) => {
    if (peer.id === trader.id) return false;
    return snapshot.positions.some((p) => {
      if (p.traderId !== peer.id || p.status !== 'open') return false;
      const a = snapshot.assets.find((item) => item.id === p.assetId);
      return a?.factorIds.some((f) => traderFactors.has(f));
    });
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8996A5] hover:text-[#F0F4F8]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>All Tracked Traders</span>
        </button>

        <button
          type="button"
          onClick={() => onStartCompare(trader.id)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-[#17222E] border border-white/[0.08] text-xs font-medium text-[#65E6B2] hover:border-[#65E6B2]/45"
        >
          <GitCompare className="h-3.5 w-3.5" />
          <span>Compare with Peers</span>
        </button>
      </div>

      {/* Trader Identity Header */}
      <section className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#8996A5]">
              <span>{trader.platform}</span>
              <span>·</span>
              <span>{trader.rank ? `Rank #${trader.rank}` : 'Unranked'}</span>
              <span>·</span>
              <span>{provenanceLabel(trader.provenance)}</span>
            </div>
            <h1 className="font-mono text-2xl font-medium text-[#F0F4F8] mt-1">
              {trader.handle}
            </h1>
            <p className="text-[13.5px] text-[#8996A5] mt-0.5">{trader.focusStyle}</p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-[10px] bg-[#0D131B] border border-white/[0.07] px-3.5 py-2.5">
              <div className="text-[11px] text-[#8996A5]">Win Rate</div>
              <div className="font-mono text-sm font-medium text-[#F0F4F8] mt-0.5 tabular-nums">
                {formatPct(trader.winRatePct, false)}
              </div>
            </div>
            <div className="rounded-[10px] bg-[#0D131B] border border-white/[0.07] px-3.5 py-2.5">
              <div className="text-[11px] text-[#8996A5]">Avg ROI</div>
              <div className="font-mono text-sm font-medium text-[#65E6B2] mt-0.5 tabular-nums">
                {formatPct(trader.avgRoiPct)}
              </div>
            </div>
            <div className="rounded-[10px] bg-[#0D131B] border border-white/[0.07] px-3.5 py-2.5">
              <div className="text-[11px] text-[#8996A5]">Sharpe Ratio</div>
              <div className="font-mono text-sm font-medium text-[#F0F4F8] mt-0.5 tabular-nums">
                {trader.sharpeRatio !== null ? trader.sharpeRatio.toFixed(2) : DATA_UNAVAILABLE}
              </div>
            </div>
            <div className="rounded-[10px] bg-[#0D131B] border border-white/[0.07] px-3.5 py-2.5">
              <div className="text-[11px] text-[#8996A5]">Long / Short</div>
              <div className="font-mono text-sm font-medium text-[#F0F4F8] mt-0.5 tabular-nums">
                {longs}L / {shorts}S
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Active & Historical Positions */}
        <div className="lg:col-span-7 space-y-6">
          <section className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-5 space-y-4">
            <h2 className="font-display text-[15px] font-medium text-[#F0F4F8]">
              Active Positions ({openPositions.length})
            </h2>
            {openPositions.length === 0 ? (
              <p className="text-xs text-[#8996A5]">No open positions recorded for this trader.</p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {openPositions.map((pos) => (
                  <div
                    key={pos.id}
                    onClick={() => onSelectAsset(pos.assetId)}
                    className="py-3 flex items-center justify-between gap-4 cursor-pointer hover:bg-[#17222E]/45 px-2 -mx-2 rounded-lg"
                  >
                    <div>
                      <div className="flex items-center gap-2 font-mono text-sm">
                        <span className="font-medium text-[#F0F4F8]">{pos.assetSymbol}</span>
                        <span
                          className={
                            pos.direction === 'long' ? 'text-[#65E6B2]' : 'text-[#F16D79]'
                          }
                        >
                          {pos.direction.toUpperCase()}
                        </span>
                      </div>
                      <div className="text-xs text-[#8996A5] font-mono mt-0.5">
                        Entry {formatPrice(pos.entryPrice)} · {formatRelativeTime(pos.entryTimestamp)}
                      </div>
                    </div>
                    <div className="text-right font-mono text-xs tabular-nums">
                      <div className="text-[#F0F4F8]">{formatUsdCompact(pos.notionalWeightUsd)}</div>
                      <div className="text-[#8996A5] mt-0.5">
                        1D {formatPct(pos.return1dPct)} · 7D {formatPct(pos.return7dPct)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-5 space-y-4">
            <h2 className="font-display text-[15px] font-medium text-[#F0F4F8]">
              Position Lifecycle Timeline ({events.length})
            </h2>
            {events.length === 0 ? (
              <p className="text-xs text-[#8996A5]">
                No discrete lifecycle events logged in this timeframe.
              </p>
            ) : (
              <div className="space-y-3">
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-[10px] bg-[#0D131B] border border-white/[0.07] p-3.5 space-y-1"
                  >
                    <div className="flex items-center justify-between font-mono text-xs">
                      <span className="text-[#65B8FF]">
                        {ev.actionType} {ev.assetSymbol} ({ev.direction.toUpperCase()})
                      </span>
                      <span className="text-[#596777]">{formatRelativeTime(ev.timestamp)}</span>
                    </div>
                    <p className="text-xs text-[#F0F4F8]">{ev.summary}</p>
                    {ev.rawExcerpt && (
                      <p className="text-[11.5px] text-[#8996A5] italic">
                        &ldquo;{ev.rawExcerpt}&rdquo;
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right: Sector Concentration, Shared Exposure Peers, Closed History */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-5 space-y-3">
            <h2 className="font-display text-[15px] font-medium text-[#F0F4F8]">
              Sector Concentration
            </h2>
            {sectorCounts.size === 0 ? (
              <p className="text-xs text-[#8996A5]">{DATA_UNAVAILABLE}</p>
            ) : (
              <div className="space-y-2">
                {Array.from(sectorCounts.entries()).map(([sectorName, count]) => (
                  <div key={sectorName} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#F0F4F8]">{sectorName}</span>
                      <span className="font-mono text-[#8996A5] tabular-nums">
                        {count} / {openPositions.length} positions
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#0D131B] overflow-hidden">
                      <div
                        className="h-full bg-[#65B8FF]"
                        style={{
                          width: `${Math.round((count / Math.max(openPositions.length, 1)) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-5 space-y-3">
            <h2 className="font-display text-[15px] font-medium text-[#F0F4F8] flex items-center gap-2">
              <Users className="h-4 w-4 text-[#65E6B2]" />
              <span>Shared Market Exposure Peers ({sharedPeers.length})</span>
            </h2>
            <p className="text-xs text-[#8996A5]">
              Traders holding positions mapped to the same underlying market factors.
            </p>
            {sharedPeers.length === 0 ? (
              <p className="text-xs text-[#596777]">No overlapping peers detected in open books.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {sharedPeers.map((peer) => (
                  <button
                    key={peer.id}
                    type="button"
                    onClick={() => onSelectTrader(peer.id)}
                    className="px-2.5 py-1.5 rounded-[8px] bg-[#0D131B] border border-white/[0.07] hover:border-[#65E6B2]/45 font-mono text-xs text-[#F0F4F8]"
                  >
                    {peer.handle}
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-5 space-y-3">
            <h2 className="font-display text-[15px] font-medium text-[#F0F4F8]">
              Recent Closed Positions ({closedPositions.length})
            </h2>
            {closedPositions.length === 0 ? (
              <p className="text-xs text-[#8996A5]">No closed positions recorded in this dataset.</p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {closedPositions.map((cp) => (
                  <div key={cp.id} className="py-2.5 flex justify-between text-xs font-mono">
                    <span className="text-[#F0F4F8]">
                      {cp.assetSymbol} ({cp.direction.toUpperCase()})
                    </span>
                    <span className="text-[#8996A5]">
                      7D {formatPct(cp.return7dPct)} · Closed{' '}
                      {cp.closedTimestamp ? formatRelativeTime(cp.closedTimestamp) : '—'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function TraderComparisonWorkbench({
  snapshot,
  compareIds,
  onToggleTrader,
  onSelectAsset,
  onOpenProfile,
}: {
  snapshot: ExposureSnapshot;
  compareIds: string[];
  onToggleTrader: (id: string) => void;
  onSelectAsset: (id: string) => void;
  onOpenProfile: (id: string) => void;
}) {
  const selectedTraders = snapshot.traders.filter((t) => compareIds.includes(t.id));

  const assetParticipation = new Map<
    string,
    Array<{ handle: string; direction: 'long' | 'short'; assetId: string }>
  >();
  const factorParticipation = new Map<string, Set<string>>();

  for (const tr of selectedTraders) {
    const openPos = snapshot.positions.filter(
      (p) => p.traderId === tr.id && p.status === 'open',
    );
    for (const p of openPos) {
      const list = assetParticipation.get(p.assetSymbol) ?? [];
      list.push({ handle: tr.handle, direction: p.direction, assetId: p.assetId });
      assetParticipation.set(p.assetSymbol, list);

      const asset = snapshot.assets.find((a) => a.id === p.assetId);
      asset?.factorIds.forEach((fId) => {
        const set = factorParticipation.get(fId) ?? new Set<string>();
        set.add(tr.handle);
        factorParticipation.set(fId, set);
      });
    }
  }

  const sharedAssets = Array.from(assetParticipation.entries()).filter(
    ([, entries]) => entries.length >= 2,
  );
  const overlappingFactors = Array.from(factorParticipation.entries())
    .filter(([, set]) => set.size >= 2)
    .map(([fId, set]) => ({
      sector: snapshot.sectors.find((s) => s.id === fId),
      traders: Array.from(set),
    }));

  return (
    <div className="space-y-6">
      <div className="rounded-[14px] bg-[#111923] border border-white/[0.07] p-4 space-y-2.5">
        <p className="text-xs text-[#8996A5]">
          Select 2 to 4 traders to compare overlapping assets, directional agreement, and shared factor exposure:
        </p>
        <div className="flex flex-wrap gap-2">
          {snapshot.traders.map((tr) => {
            const active = compareIds.includes(tr.id);
            return (
              <button
                key={tr.id}
                type="button"
                onClick={() => onToggleTrader(tr.id)}
                className={`px-2.5 py-1.5 rounded-[8px] font-mono text-xs border transition-colors ${
                  active
                    ? 'bg-[#17222E] border-[#65E6B2]/50 text-[#65E6B2]'
                    : 'bg-[#0D131B] border-white/[0.07] text-[#8996A5] hover:text-[#F0F4F8]'
                }`}
              >
                {tr.handle}
              </button>
            );
          })}
        </div>
      </div>

      {selectedTraders.length < 2 ? (
        <div className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-8 text-center text-sm text-[#8996A5]">
          Select at least two traders above to compare exposure overlap.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {selectedTraders.map((tr) => {
              const openPos = snapshot.positions.filter(
                (p) => p.traderId === tr.id && p.status === 'open',
              );
              const longs = openPos.filter((p) => p.direction === 'long').length;
              return (
                <div
                  key={tr.id}
                  className="rounded-[14px] bg-[#111923] border border-white/[0.07] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(tr.id)}
                      className="font-mono text-sm font-medium text-[#65E6B2] hover:underline"
                    >
                      {tr.handle}
                    </button>
                    <span className="font-mono text-xs text-[#596777]">
                      {tr.rank ? `#${tr.rank}` : tr.platform}
                    </span>
                  </div>
                  <div className="text-xs space-y-1 font-mono tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-[#8996A5]">Win Rate</span>
                      <span className="text-[#F0F4F8]">{formatPct(tr.winRatePct, false)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#8996A5]">Avg ROI</span>
                      <span className="text-[#65E6B2]">{formatPct(tr.avgRoiPct)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#8996A5]">Active Book</span>
                      <span className="text-[#F0F4F8]">
                        {openPos.length} ({longs}L/{openPos.length - longs}S)
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-5 space-y-3">
              <h2 className="font-display text-[15px] font-medium text-[#F0F4F8]">
                Direct Shared Assets & Directional Agreement
              </h2>
              {sharedAssets.length === 0 ? (
                <p className="text-xs text-[#8996A5]">
                  No direct overlapping tickers among selected traders—inspect overlapping underlying factors on the right.
                </p>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {sharedAssets.map(([symbol, entries]) => {
                    const longs = entries.filter((e) => e.direction === 'long').length;
                    const agreementPct = Math.round(
                      (Math.max(longs, entries.length - longs) / entries.length) * 100,
                    );
                    return (
                      <div key={symbol} className="py-3 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => onSelectAsset(entries[0].assetId)}
                            className="font-mono text-sm font-medium text-[#F0F4F8] hover:text-[#65B8FF]"
                          >
                            {symbol}
                          </button>
                          <span className="font-mono text-xs text-[#65B8FF]">
                            {agreementPct}% agreement ({entries.length} traders)
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-3 font-mono text-xs">
                          {entries.map((e) => (
                            <span
                              key={e.handle}
                              className={
                                e.direction === 'long' ? 'text-[#65E6B2]' : 'text-[#F16D79]'
                              }
                            >
                              {e.handle}: {e.direction.toUpperCase()}
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-5 space-y-3">
              <h2 className="font-display text-[15px] font-medium text-[#F0F4F8]">
                Overlapping Underlying Market Factors
              </h2>
              {overlappingFactors.length === 0 ? (
                <p className="text-xs text-[#8996A5]">
                  No shared sector factors detected across selected traders.
                </p>
              ) : (
                <div className="space-y-3">
                  {overlappingFactors.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-[12px] bg-[#0D131B] border border-white/[0.07] p-3.5 space-y-1.5"
                    >
                      <div className="text-xs font-medium text-[#F0F4F8]">
                        {item.sector?.name ?? 'Shared Factor'}
                      </div>
                      <p className="text-xs text-[#8996A5]">
                        {item.sector?.description}
                      </p>
                      <div className="font-mono text-[11.5px] text-[#65E6B2] pt-1">
                        Overlapping Traders: {item.traders.join(', ')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
