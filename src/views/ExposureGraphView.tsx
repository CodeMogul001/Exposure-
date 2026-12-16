import { useState } from 'react';
import { Layers, Network, RotateCcw, ShieldAlert, Users } from 'lucide-react';
import type { ExposureSnapshot, GraphNode } from '../types/exposure';
import {
  DATA_UNAVAILABLE,
  formatPct,
  formatPrice,
  formatRelativeTime,
  formatUsdCompact,
} from '../utils/formatters';
import { NetworkGraphCanvas } from '../components/NetworkGraphCanvas';
import { DataTransparencyBar } from '../components/DataTransparencyBar';

interface ExposureGraphViewProps {
  snapshot: ExposureSnapshot;
  onOpenFullTraderProfile: (traderId: string) => void;
}

export function ExposureGraphView({
  snapshot,
  onOpenFullTraderProfile,
}: ExposureGraphViewProps) {
  const [sectorFilter, setSectorFilter] = useState('all');
  const [assetFilter, setAssetFilter] = useState('all');
  const [traderFilter, setTraderFilter] = useState('all');
  const [directionFilter, setDirectionFilter] = useState<'all' | 'long' | 'short'>('all');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const selectedNode = selectedNodeId
    ? snapshot.graph.nodes.find((n) => n.id === selectedNodeId) ?? null
    : null;

  const resetAll = () => {
    setSectorFilter('all');
    setAssetFilter('all');
    setTraderFilter('all');
    setDirectionFilter('all');
    setSelectedNodeId(null);
  };

  const selectedAsset =
    selectedNode?.kind === 'asset'
      ? snapshot.assets.find((a) => a.id === selectedNode.id) ?? null
      : null;
  const selectedTrader =
    selectedNode?.kind === 'trader'
      ? snapshot.traders.find((t) => t.id === selectedNode.id) ?? null
      : null;
  const selectedSector =
    selectedNode?.kind === 'sector'
      ? snapshot.sectors.find((s) => s.id === selectedNode.id) ?? null
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1 max-w-3xl">
          <h1 className="font-display text-2xl lg:text-[26px] font-medium tracking-tight text-[#F0F4F8] text-balance">
            Exposure Graph
          </h1>
          <p className="text-[13.5px] text-[#8996A5]">
            Reveal hidden relationships between seemingly unrelated positions through explicit sector and market-factor mapping.
          </p>
        </div>

        {(sectorFilter !== 'all' ||
          assetFilter !== 'all' ||
          traderFilter !== 'all' ||
          directionFilter !== 'all' ||
          selectedNodeId !== null) && (
          <button
            type="button"
            onClick={resetAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-[#111923] border border-white/[0.08] text-xs font-medium text-[#F0F4F8] hover:border-[#65E6B2]/40 transition-colors self-start md:self-auto"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Graph Filters</span>
          </button>
        )}
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 rounded-[16px] bg-[#111923] border border-white/[0.07] p-5 space-y-4">
          <NetworkGraphCanvas
            graph={snapshot.graph}
            sectors={snapshot.sectors}
            selectedNodeId={selectedNodeId}
            onSelectNode={(node: GraphNode) => setSelectedNodeId(node.id)}
            heightClass="h-[540px]"
            sectorFilter={sectorFilter}
            assetFilter={assetFilter}
            traderFilter={traderFilter}
            directionFilter={directionFilter}
            onSectorFilterChange={setSectorFilter}
            onAssetFilterChange={setAssetFilter}
            onTraderFilterChange={setTraderFilter}
            onDirectionFilterChange={setDirectionFilter}
          />
          <DataTransparencyBar
            snapshot={snapshot}
            sectionTitle="Exposure Relationship Graph"
            methodology="Maps live open positions from /v2/positions & /v2/events onto explicit sector/factor nodes. Layout coordinates and selection persist across 30s refreshes; newly added edges highlight automatically."
          />
        </div>

        {/* Right Side Intelligence Panel */}
        <aside className="xl:col-span-4 rounded-[16px] bg-[#111923] border border-white/[0.07] p-5 space-y-5">
          {!selectedNode && (
            <>
              <div className="space-y-1">
                <h2 className="font-display text-[15px] font-medium text-[#F0F4F8] flex items-center gap-2">
                  <Network className="h-4 w-4 text-[#65B8FF]" />
                  <span>Detected Shared Factor Clusters</span>
                </h2>
                <p className="text-xs text-[#8996A5] leading-relaxed">
                  Click any cluster to isolate it on the graph, or click any node directly to inspect its full exposure profile.
                </p>
              </div>

              {snapshot.graph.sharedClusters.length === 0 ? (
                <div className="rounded-[12px] bg-[#0D131B] border border-white/[0.07] p-4 text-xs text-[#596777]">
                  {DATA_UNAVAILABLE} — Shared factor clusters appear once two or more assets share active tracked positions.
                </div>
              ) : (
                <div className="space-y-3">
                  {snapshot.graph.sharedClusters.map((cluster) => (
                    <button
                      key={cluster.factorId}
                      type="button"
                      onClick={() => {
                        setSectorFilter(cluster.factorId);
                        const secNode = snapshot.graph.nodes.find(
                          (n) => n.id === cluster.factorId,
                        );
                        if (secNode) setSelectedNodeId(secNode.id);
                      }}
                      className="w-full text-left rounded-[12px] bg-[#0D131B] border border-white/[0.07] hover:border-[#65B8FF]/45 p-3.5 space-y-2 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#F0F4F8]">
                          {cluster.factorName}
                        </span>
                        <span
                          className={`font-mono text-xs ${
                            cluster.netDirection === 'Long'
                              ? 'text-[#65E6B2]'
                              : cluster.netDirection === 'Short'
                                ? 'text-[#F16D79]'
                                : 'text-[#F4B860]'
                          }`}
                        >
                          {cluster.directionalAgreementPct}% {cluster.netDirection}
                        </span>
                      </div>
                      <p className="text-xs text-[#8996A5] leading-relaxed">
                        {cluster.explanation}
                      </p>
                      <div className="flex items-center gap-2 pt-0.5 font-mono text-[11px] text-[#65B8FF]">
                        <span>Assets: {cluster.assets.join(' · ')}</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              <div className="border-t border-white/[0.07] pt-4 space-y-1.5">
                <p className="text-xs font-medium text-[#F0F4F8] flex items-center gap-1.5">
                  <ShieldAlert className="h-3.5 w-3.5 text-[#F4B860]" />
                  Explicit Factor Mapping Rule
                </p>
                <p className="text-xs text-[#8996A5] leading-relaxed">
                  EXPOSURE never assumes correlation from ticker similarity alone. Shared exposure links require explicit sector-factor membership and historical co-movement metadata.
                </p>
              </div>
            </>
          )}

          {/* Selected Asset Details */}
          {selectedAsset && (() => {
            const openPos = snapshot.positions.filter(
              (p) => p.assetId === selectedAsset.id && p.status === 'open',
            );
            const crowd = snapshot.crowding.find((c) => c.assetId === selectedAsset.id);
            const knownNotional = openPos.filter((p) => p.notionalWeightUsd !== null);
            const aggregateUsd =
              knownNotional.length > 0
                ? knownNotional.reduce((s, p) => s + (p.notionalWeightUsd ?? 0), 0)
                : null;
            const relatedAssets = snapshot.assets.filter(
              (a) =>
                a.id !== selectedAsset.id &&
                a.factorIds.some((f) => selectedAsset.factorIds.includes(f)),
            );
            const assetEvents = snapshot.events.filter((e) => e.assetId === selectedAsset.id);
            const sectorObj = snapshot.sectors.find((s) => s.id === selectedAsset.sectorId);

            return (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-[11px] text-[#65B8FF] uppercase">
                      Asset Exposure Detail
                    </span>
                    <h2 className="text-lg font-medium text-[#F0F4F8]">
                      {selectedAsset.symbol} · {selectedAsset.name}
                    </h2>
                    <p className="text-xs text-[#8996A5]">{selectedAsset.sectorName}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedNodeId(null)}
                    className="text-xs text-[#8996A5] hover:text-[#F0F4F8]"
                  >
                    Back
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-[10px] bg-[#0D131B] border border-white/[0.07] p-3">
                    <span className="text-[#8996A5]">Active Positions</span>
                    <p className="font-mono text-lg font-medium text-[#F0F4F8] mt-0.5">
                      {openPos.length}
                    </p>
                  </div>
                  <div className="rounded-[10px] bg-[#0D131B] border border-white/[0.07] p-3">
                    <span className="text-[#8996A5]">Aggregate Exposure</span>
                    <p className="font-mono text-sm font-medium text-[#F0F4F8] mt-1">
                      {formatUsdCompact(aggregateUsd)}
                    </p>
                  </div>
                </div>

                {crowd && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between font-mono text-xs">
                      <span className="text-[#65E6B2]">
                        Long {crowd.longPct}% ({crowd.longTraders})
                      </span>
                      <span className="text-[#F16D79]">
                        Short {crowd.shortPct}% ({crowd.shortTraders})
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#0D131B] overflow-hidden flex">
                      <div className="bg-[#65E6B2]" style={{ width: `${crowd.longPct}%` }} />
                      <div className="bg-[#F16D79]" style={{ width: `${crowd.shortPct}%` }} />
                    </div>
                  </div>
                )}

                {sectorObj && (
                  <div className="border-t border-white/[0.07] pt-3 space-y-1 text-xs">
                    <p className="font-medium text-[#F0F4F8]">
                      Underlying Factor: {sectorObj.name}
                    </p>
                    <p className="text-[#8996A5]">{sectorObj.historicalCorrelationNote}</p>
                  </div>
                )}

                {relatedAssets.length > 0 && (
                  <div className="border-t border-white/[0.07] pt-3 space-y-2">
                    <p className="text-xs font-medium text-[#F0F4F8]">Related Assets</p>
                    <div className="flex flex-wrap gap-1.5">
                      {relatedAssets.map((ra) => (
                        <button
                          key={ra.id}
                          type="button"
                          onClick={() => {
                            const node = snapshot.graph.nodes.find((n) => n.id === ra.id);
                            if (node) setSelectedNodeId(node.id);
                          }}
                          className="px-2.5 py-1 rounded-[7px] bg-[#0D131B] border border-white/[0.07] hover:border-[#65B8FF]/50 font-mono text-xs text-[#F0F4F8]"
                        >
                          {ra.symbol}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="border-t border-white/[0.07] pt-3 space-y-2">
                  <p className="text-xs font-medium text-[#F0F4F8]">
                    Associated Traders ({openPos.length})
                  </p>
                  <div className="max-h-48 overflow-y-auto divide-y divide-white/[0.06]">
                    {openPos.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          const node = snapshot.graph.nodes.find((n) => n.id === p.traderId);
                          if (node) setSelectedNodeId(node.id);
                        }}
                        className="w-full py-2 flex items-center justify-between text-xs hover:bg-[#17222E]/60 px-1.5 rounded text-left"
                      >
                        <span className="font-mono text-[#F0F4F8]">{p.traderHandle}</span>
                        <span
                          className={`font-mono ${
                            p.direction === 'long' ? 'text-[#65E6B2]' : 'text-[#F16D79]'
                          }`}
                        >
                          {p.direction.toUpperCase()} · {formatPrice(p.entryPrice)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {assetEvents.length > 0 && (
                  <div className="border-t border-white/[0.07] pt-3 space-y-1.5">
                    <p className="text-xs font-medium text-[#F0F4F8]">
                      Historical Exposure Changes
                    </p>
                    {assetEvents.slice(0, 3).map((ev) => (
                      <div key={ev.id} className="text-xs text-[#8996A5]">
                        <span className="font-mono text-[#65B8FF]">{ev.actionType}</span>{' '}
                        {ev.traderHandle} · {formatRelativeTime(ev.timestamp)}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Selected Trader Details */}
          {selectedTrader && (() => {
            const trPos = snapshot.positions.filter(
              (p) => p.traderId === selectedTrader.id && p.status === 'open',
            );
            const trEvents = snapshot.events.filter((e) => e.traderId === selectedTrader.id);
            const sectorCounts = new Map<string, number>();
            const factorIds = new Set<string>();
            for (const pos of trPos) {
              const a = snapshot.assets.find((item) => item.id === pos.assetId);
              if (a) {
                sectorCounts.set(a.sectorName, (sectorCounts.get(a.sectorName) ?? 0) + 1);
                a.factorIds.forEach((f) => factorIds.add(f));
              }
            }
            const sharedTraders = snapshot.traders.filter((peer) => {
              if (peer.id === selectedTrader.id) return false;
              const pPos = snapshot.positions.filter(
                (p) => p.traderId === peer.id && p.status === 'open',
              );
              return pPos.some((pp) => {
                const a = snapshot.assets.find((item) => item.id === pp.assetId);
                return a?.factorIds.some((f) => factorIds.has(f));
              });
            });

            return (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-[11px] text-[#65E6B2] uppercase">
                      Trader Exposure Detail
                    </span>
                    <h2 className="text-lg font-medium text-[#F0F4F8] font-mono">
                      {selectedTrader.handle}
                    </h2>
                    <p className="text-xs text-[#8996A5]">{selectedTrader.focusStyle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedNodeId(null)}
                    className="text-xs text-[#8996A5] hover:text-[#F0F4F8]"
                  >
                    Back
                  </button>
                </div>

                <div className="space-y-2 border-t border-white/[0.07] pt-3">
                  <p className="text-xs font-medium text-[#F0F4F8]">
                    Current Tracked Positions ({trPos.length})
                  </p>
                  <div className="divide-y divide-white/[0.06]">
                    {trPos.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          const node = snapshot.graph.nodes.find((n) => n.id === p.assetId);
                          if (node) setSelectedNodeId(node.id);
                        }}
                        className="w-full py-2 flex items-center justify-between text-xs hover:bg-[#17222E]/60 px-1.5 rounded text-left"
                      >
                        <span className="font-mono font-medium text-[#F0F4F8]">
                          {p.assetSymbol}
                        </span>
                        <span
                          className={`font-mono ${
                            p.direction === 'long' ? 'text-[#65E6B2]' : 'text-[#F16D79]'
                          }`}
                        >
                          {p.direction.toUpperCase()} · {formatPct(p.return1dPct)} 1D
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t border-white/[0.07] pt-3 space-y-1.5">
                  <p className="text-xs font-medium text-[#F0F4F8] flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5 text-[#65B8FF]" />
                    Sector Concentration
                  </p>
                  {Array.from(sectorCounts.entries()).map(([secName, cnt]) => (
                    <div key={secName} className="flex justify-between text-xs text-[#8996A5]">
                      <span>{secName}</span>
                      <span className="font-mono text-[#F0F4F8]">
                        {cnt} / {trPos.length}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="border-t border-white/[0.07] pt-3 space-y-2">
                  <p className="text-xs font-medium text-[#F0F4F8] flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-[#65E6B2]" />
                    Shared Exposure Peers ({sharedTraders.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {sharedTraders.slice(0, 6).map((peer) => (
                      <button
                        key={peer.id}
                        type="button"
                        onClick={() => {
                          const node = snapshot.graph.nodes.find((n) => n.id === peer.id);
                          if (node) setSelectedNodeId(node.id);
                        }}
                        className="px-2 py-1 rounded-[7px] bg-[#0D131B] border border-white/[0.07] font-mono text-xs text-[#F0F4F8] hover:border-[#65E6B2]/50"
                      >
                        {peer.handle}
                      </button>
                    ))}
                  </div>
                </div>

                {trEvents.length > 0 && (
                  <div className="border-t border-white/[0.07] pt-3 space-y-1.5">
                    <p className="text-xs font-medium text-[#F0F4F8]">Recent Position Activity</p>
                    {trEvents.slice(0, 3).map((ev) => (
                      <div key={ev.id} className="text-xs text-[#8996A5]">
                        <span className="font-mono text-[#65B8FF]">{ev.actionType}</span>{' '}
                        {ev.assetSymbol} · {formatRelativeTime(ev.timestamp)}
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onOpenFullTraderProfile(selectedTrader.id)}
                  className="w-full py-2 px-3 rounded-[9px] bg-[#17222E] border border-[#65E6B2]/35 text-xs font-medium text-[#65E6B2] hover:bg-[#65E6B2]/10"
                >
                  Open Full Trader Intelligence Profile
                </button>
              </div>
            );
          })()}

          {/* Selected Sector Details */}
          {selectedSector && (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[11px] text-[#65B8FF] uppercase">
                    Sector Factor Detail
                  </span>
                  <h2 className="text-lg font-medium text-[#F0F4F8]">
                    {selectedSector.sector}
                  </h2>
                  <p className="text-xs text-[#8996A5]">{selectedSector.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedNodeId(null)}
                  className="text-xs text-[#8996A5] hover:text-[#F0F4F8]"
                >
                  Back
                </button>
              </div>
              <p className="text-xs text-[#8996A5] leading-relaxed">
                {selectedSector.description}
              </p>
              <div className="rounded-[10px] bg-[#0D131B] border border-white/[0.07] p-3 text-xs space-y-1.5">
                <p className="text-[#F0F4F8] font-medium">Macro Driver</p>
                <p className="text-[#8996A5]">{selectedSector.macroDriver}</p>
                <p className="text-[#F0F4F8] font-medium pt-1">Historical Correlation Context</p>
                <p className="text-[#8996A5]">{selectedSector.historicalCorrelationNote}</p>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
