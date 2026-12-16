import { ArrowUpRight, ExternalLink, Layers, Users, X } from 'lucide-react';
import type { ExposureSnapshot } from '../types/exposure';
import {
  formatPct,
  formatPrice,
  formatRelativeTime,
  formatUsdCompact,
  provenanceLabel,
} from '../utils/formatters';

export type InspectorTarget =
  | { type: 'asset'; id: string }
  | { type: 'trader'; id: string }
  | { type: 'sector'; id: string }
  | { type: 'event'; id: string }
  | null;

interface DetailInspectorDrawerProps {
  target: InspectorTarget;
  snapshot: ExposureSnapshot;
  onClose: () => void;
  onSelectAsset: (id: string) => void;
  onSelectTrader: (id: string) => void;
  onOpenFullTraderProfile: (traderId: string) => void;
}

export function DetailInspectorDrawer({
  target,
  snapshot,
  onClose,
  onSelectAsset,
  onSelectTrader,
  onOpenFullTraderProfile,
}: DetailInspectorDrawerProps) {
  if (!target) return null;

  const asset = target.type === 'asset' ? snapshot.assets.find((a) => a.id === target.id) : null;
  const trader = target.type === 'trader' ? snapshot.traders.find((t) => t.id === target.id) : null;
  const sector = target.type === 'sector' ? snapshot.sectors.find((s) => s.id === target.id) : null;
  const event = target.type === 'event' ? snapshot.events.find((e) => e.id === target.id) : null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        className="relative z-10 w-full max-w-lg h-full bg-[#0D131B] border-l border-white/[0.08] shadow-2xl flex flex-col"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07]">
          <div>
            <p className="text-[11px] font-mono text-[#65B8FF] uppercase tracking-wider">
              {target.type === 'asset' && 'Asset Exposure Profile'}
              {target.type === 'trader' && 'Trader Exposure Summary'}
              {target.type === 'sector' && 'Sector & Factor Mapping'}
              {target.type === 'event' && 'Lifecycle Event Evidence'}
            </p>
            <h2 className="text-lg font-semibold text-[#F0F4F8] mt-0.5">
              {asset && `${asset.symbol} · ${asset.name}`}
              {trader && trader.handle}
              {sector && sector.sector}
              {event && `${event.actionType} ${event.assetSymbol}`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="h-8 w-8 flex items-center justify-center rounded-lg bg-[#111923] border border-white/[0.07] text-[#8996A5] hover:text-[#F0F4F8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* ASSET INSPECTOR */}
          {asset && (() => {
            const crowd = snapshot.crowding.find((c) => c.assetId === asset.id);
            const openPos = snapshot.positions.filter(
              (p) => p.assetId === asset.id && p.status === 'open',
            );
            const assetEvents = snapshot.events.filter((e) => e.assetId === asset.id);
            const relatedAssets = snapshot.assets.filter(
              (a) =>
                a.id !== asset.id &&
                a.factorIds.some((f) => asset.factorIds.includes(f)),
            );
            const sectorObj = snapshot.sectors.find((s) => s.id === asset.sectorId);
            const knownNotional = openPos.filter((p) => p.notionalWeightUsd !== null);
            const aggregateNotional =
              knownNotional.length > 0
                ? knownNotional.reduce((s, p) => s + (p.notionalWeightUsd ?? 0), 0)
                : null;

            return (
              <>
                <div className="text-xs text-[#8996A5] flex flex-wrap items-center gap-2">
                  <span>{asset.sectorName}</span>
                  <span>·</span>
                  <span className="font-mono">{formatPrice(asset.priceUsd)}</span>
                  <span>·</span>
                  <span>{provenanceLabel(asset.provenance)}</span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-[12px] bg-[#111923] border border-white/[0.07] p-3.5">
                    <p className="text-xs text-[#8996A5]">Active Positions</p>
                    <p className="font-mono text-xl font-semibold text-[#F0F4F8] mt-1">
                      {openPos.length}
                    </p>
                    <p className="text-xs text-[#8996A5] mt-1">
                      {crowd?.longTraders ?? 0} Long · {crowd?.shortTraders ?? 0} Short
                    </p>
                  </div>
                  <div className="rounded-[12px] bg-[#111923] border border-white/[0.07] p-3.5">
                    <p className="text-xs text-[#8996A5]">Disclosed Exposure</p>
                    <p className="font-mono text-xl font-semibold text-[#F0F4F8] mt-1">
                      {formatUsdCompact(aggregateNotional)}
                    </p>
                    <p className="text-xs text-[#8996A5] mt-1">
                      Crowding {crowd ? `${crowd.score}/100` : 'Unavailable'}
                    </p>
                  </div>
                </div>

                {/* Directional Distribution Bar */}
                {crowd && (
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#65E6B2] font-mono">
                        Long {crowd.longPct}% ({crowd.longTraders})
                      </span>
                      <span className="text-[#F16D79] font-mono">
                        Short {crowd.shortPct}% ({crowd.shortTraders})
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#17222E] overflow-hidden flex">
                      <div
                        className="bg-[#65E6B2] h-full"
                        style={{ width: `${crowd.longPct}%` }}
                      />
                      <div
                        className="bg-[#F16D79] h-full"
                        style={{ width: `${crowd.shortPct}%` }}
                      />
                    </div>
                  </div>
                )}

                {sectorObj && (
                  <div className="border-t border-white/[0.07] pt-4 space-y-1.5">
                    <p className="text-xs font-medium text-[#F0F4F8] flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-[#65B8FF]" />
                      Underlying Market Factor: {sectorObj.name}
                    </p>
                    <p className="text-xs text-[#8996A5] leading-relaxed">
                      {sectorObj.description}
                    </p>
                    <p className="text-[11.5px] text-[#596777]">
                      Macro Driver: {sectorObj.macroDriver}
                    </p>
                  </div>
                )}

                {relatedAssets.length > 0 && (
                  <div className="border-t border-white/[0.07] pt-4 space-y-2">
                    <p className="text-xs font-medium text-[#F0F4F8]">
                      Factor-Linked Assets (Shared Exposure)
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {relatedAssets.map((ra) => (
                        <button
                          key={ra.id}
                          type="button"
                          onClick={() => onSelectAsset(ra.id)}
                          className="px-2.5 py-1.5 rounded-[8px] bg-[#111923] border border-white/[0.07] hover:border-[#65B8FF]/50 font-mono text-xs text-[#F0F4F8] transition-colors"
                        >
                          {ra.symbol} · {ra.sectorName}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="border-t border-white/[0.07] pt-4 space-y-2.5">
                  <p className="text-xs font-medium text-[#F0F4F8]">
                    Associated Tracked Traders ({openPos.length})
                  </p>
                  <div className="divide-y divide-white/[0.06] rounded-[12px] bg-[#111923] border border-white/[0.07]">
                    {openPos.map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => onSelectTrader(pos.traderId)}
                        className="w-full flex items-center justify-between px-3.5 py-2.5 hover:bg-[#17222E] text-left transition-colors"
                      >
                        <div>
                          <span className="font-mono text-xs font-medium text-[#F0F4F8]">
                            {pos.traderHandle}
                          </span>
                          <span className="ml-2 text-xs text-[#596777]">
                            Entry {formatPrice(pos.entryPrice)}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 font-mono text-xs">
                          <span
                            className={
                              pos.direction === 'long' ? 'text-[#65E6B2]' : 'text-[#F16D79]'
                            }
                          >
                            {pos.direction.toUpperCase()}
                          </span>
                          <span className="text-[#8996A5]">
                            {formatUsdCompact(pos.notionalWeightUsd)}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {assetEvents.length > 0 && (
                  <div className="border-t border-white/[0.07] pt-4 space-y-2">
                    <p className="text-xs font-medium text-[#F0F4F8]">
                      Recent Exposure Changes ({assetEvents.length})
                    </p>
                    <div className="space-y-2">
                      {assetEvents.slice(0, 5).map((ev) => (
                        <div
                          key={ev.id}
                          className="rounded-[10px] bg-[#111923] border border-white/[0.07] p-3 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between font-mono">
                            <span className="text-[#65B8FF]">
                              {ev.actionType} · {ev.traderHandle}
                            </span>
                            <span className="text-[#596777]">
                              {formatRelativeTime(ev.timestamp)}
                            </span>
                          </div>
                          <p className="text-[#8996A5]">{ev.summary}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            );
          })()}

          {/* TRADER INSPECTOR */}
          {trader && (() => {
            const trPos = snapshot.positions.filter(
              (p) => p.traderId === trader.id && p.status === 'open',
            );
            const trEvents = snapshot.events.filter((e) => e.traderId === trader.id);
            const traderFactors = new Set<string>();
            for (const p of trPos) {
              const a = snapshot.assets.find((item) => item.id === p.assetId);
              a?.factorIds.forEach((f) => traderFactors.add(f));
            }
            const sharedPeers = snapshot.traders.filter((peer) => {
              if (peer.id === trader.id) return false;
              const peerPos = snapshot.positions.filter(
                (p) => p.traderId === peer.id && p.status === 'open',
              );
              return peerPos.some((pp) => {
                const a = snapshot.assets.find((item) => item.id === pp.assetId);
                return a?.factorIds.some((f) => traderFactors.has(f));
              });
            });

            return (
              <>
                <div className="text-xs text-[#8996A5] flex flex-wrap items-center gap-2">
                  <span>{trader.platform}</span>
                  <span>·</span>
                  <span>{trader.rank ? `Rank #${trader.rank}` : 'Unranked'}</span>
                  <span>·</span>
                  <span>{trader.focusStyle}</span>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-[10px] bg-[#111923] border border-white/[0.07] p-3">
                    <p className="text-[11px] text-[#8996A5]">Win Rate</p>
                    <p className="font-mono text-base font-semibold text-[#F0F4F8] mt-1">
                      {formatPct(trader.winRatePct, false)}
                    </p>
                  </div>
                  <div className="rounded-[10px] bg-[#111923] border border-white/[0.07] p-3">
                    <p className="text-[11px] text-[#8996A5]">Avg ROI</p>
                    <p className="font-mono text-base font-semibold text-[#65E6B2] mt-1">
                      {formatPct(trader.avgRoiPct)}
                    </p>
                  </div>
                  <div className="rounded-[10px] bg-[#111923] border border-white/[0.07] p-3">
                    <p className="text-[11px] text-[#8996A5]">Sharpe</p>
                    <p className="font-mono text-base font-semibold text-[#F0F4F8] mt-1">
                      {trader.sharpeRatio !== null ? trader.sharpeRatio.toFixed(2) : 'Unavailable'}
                    </p>
                  </div>
                </div>

                <div className="border-t border-white/[0.07] pt-4 space-y-2.5">
                  <p className="text-xs font-medium text-[#F0F4F8]">
                    Active Tracked Positions ({trPos.length})
                  </p>
                  <div className="divide-y divide-white/[0.06] rounded-[12px] bg-[#111923] border border-white/[0.07]">
                    {trPos.map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => onSelectAsset(pos.assetId)}
                        className="w-full flex items-center justify-between px-3.5 py-2.5 hover:bg-[#17222E] text-left transition-colors"
                      >
                        <div>
                          <span className="font-mono text-xs font-semibold text-[#F0F4F8]">
                            {pos.assetSymbol}
                          </span>
                          <span className="ml-2 text-xs text-[#596777]">
                            Entry {formatPrice(pos.entryPrice)}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 font-mono text-xs">
                          <span
                            className={
                              pos.direction === 'long' ? 'text-[#65E6B2]' : 'text-[#F16D79]'
                            }
                          >
                            {pos.direction.toUpperCase()}
                          </span>
                          <span className="text-[#8996A5]">
                            1D {formatPct(pos.return1dPct)}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t border-white/[0.07] pt-4 space-y-2">
                  <p className="text-xs font-medium text-[#F0F4F8] flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-[#65B8FF]" />
                    Shared Underlying Factor Exposure ({sharedPeers.length} Peers)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {sharedPeers.slice(0, 8).map((peer) => (
                      <button
                        key={peer.id}
                        type="button"
                        onClick={() => onSelectTrader(peer.id)}
                        className="px-2.5 py-1 rounded-[8px] bg-[#111923] border border-white/[0.07] hover:border-[#65E6B2]/50 font-mono text-xs text-[#F0F4F8]"
                      >
                        {peer.handle}
                      </button>
                    ))}
                  </div>
                </div>

                {trEvents.length > 0 && (
                  <div className="border-t border-white/[0.07] pt-4 space-y-2">
                    <p className="text-xs font-medium text-[#F0F4F8]">Recent Lifecycle Activity</p>
                    <div className="space-y-2">
                      {trEvents.slice(0, 4).map((ev) => (
                        <div
                          key={ev.id}
                          className="rounded-[10px] bg-[#111923] border border-white/[0.07] p-3 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between font-mono">
                            <span className="text-[#65B8FF]">
                              {ev.actionType} {ev.assetSymbol}
                            </span>
                            <span className="text-[#596777]">
                              {formatRelativeTime(ev.timestamp)}
                            </span>
                          </div>
                          <p className="text-[#8996A5]">{ev.summary}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFullTraderProfile(trader.id);
                  }}
                  className="w-full py-2.5 px-4 rounded-[10px] bg-[#17222E] border border-[#65E6B2]/35 text-xs font-medium text-[#65E6B2] hover:bg-[#65E6B2]/10 flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Open Full Trader Profile & Comparison</span>
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              </>
            );
          })()}

          {/* SECTOR INSPECTOR */}
          {sector && (() => {
            const sectorAssets = snapshot.assets.filter(
              (a) => a.sectorId === sector.id || a.factorIds.includes(sector.id),
            );
            return (
              <div className="space-y-4">
                <p className="text-sm text-[#F0F4F8] font-medium">{sector.name}</p>
                <p className="text-xs text-[#8996A5] leading-relaxed">{sector.description}</p>
                <div className="rounded-[12px] bg-[#111923] border border-white/[0.07] p-3.5 space-y-2 text-xs">
                  <div>
                    <span className="text-[#596777]">Macro Driver: </span>
                    <span className="text-[#F0F4F8]">{sector.macroDriver}</span>
                  </div>
                  <div>
                    <span className="text-[#596777]">Correlation Context: </span>
                    <span className="text-[#8996A5]">{sector.historicalCorrelationNote}</span>
                  </div>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#F0F4F8]">
                    Mapped Assets ({sectorAssets.length})
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {sectorAssets.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => onSelectAsset(a.id)}
                        className="p-2.5 rounded-[10px] bg-[#111923] border border-white/[0.07] hover:border-[#65B8FF]/50 text-left"
                      >
                        <div className="font-mono text-xs font-semibold text-[#F0F4F8]">
                          {a.symbol}
                        </div>
                        <div className="text-[11px] text-[#8996A5] truncate">{a.name}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* EVENT INSPECTOR */}
          {event && (
            <div className="space-y-4">
              <div className="text-xs text-[#8996A5] flex items-center gap-2">
                <span className="font-mono text-[#65B8FF]">{event.traderHandle}</span>
                <span>·</span>
                <span>{event.platform}</span>
                <span>·</span>
                <span>{formatRelativeTime(event.timestamp)}</span>
              </div>
              <p className="text-sm text-[#F0F4F8] leading-relaxed">{event.summary}</p>
              {event.rawExcerpt && (
                <div className="rounded-[12px] bg-[#111923] border border-white/[0.07] p-3.5 text-xs text-[#8996A5] italic">
                  &ldquo;{event.rawExcerpt}&rdquo;
                </div>
              )}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-[10px] bg-[#111923] border border-white/[0.07] p-3">
                  <p className="text-[#596777]">Execution / Entry Price</p>
                  <p className="font-mono text-sm text-[#F0F4F8] mt-1">
                    {formatPrice(event.price)}
                  </p>
                </div>
                <div className="rounded-[10px] bg-[#111923] border border-white/[0.07] p-3">
                  <p className="text-[#596777]">Disclosed Size Delta</p>
                  <p className="font-mono text-sm text-[#F0F4F8] mt-1">
                    {formatUsdCompact(event.sizeDeltaUsd)}
                  </p>
                </div>
              </div>
              <div className="text-xs text-[#8996A5] space-y-1">
                <p>
                  Provenance: <span className="text-[#F0F4F8]">{provenanceLabel(event.provenance)}</span>
                </p>
                {event.rawEventType && (
                  <p>
                    Raw Centaur Event Kind:{' '}
                    <span className="font-mono text-[#F0F4F8]">{event.rawEventType}</span>
                  </p>
                )}
                <p>
                  Position ID: <span className="font-mono text-[#F0F4F8]">{event.positionId}</span>
                  {event.messageId && (
                    <>
                      {' '}
                      · Message ID:{' '}
                      <span className="font-mono text-[#F0F4F8]">{event.messageId}</span>
                    </>
                  )}
                </p>
                <p>
                  Flags:{' '}
                  {event.impliedFlag || event.lateFlag || event.retrospectiveFlag
                    ? [
                        event.impliedFlag ? 'Implied disclosure' : '',
                        event.lateFlag ? 'Late report' : '',
                        event.retrospectiveFlag ? 'Retrospective' : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')
                    : 'Direct timely disclosure'}
                </p>
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => onSelectAsset(event.assetId)}
                  className="flex-1 py-2 px-3 rounded-[10px] bg-[#111923] border border-white/[0.08] text-xs font-medium text-[#F0F4F8] hover:border-[#65B8FF]/50"
                >
                  Inspect {event.assetSymbol}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectTrader(event.traderId)}
                  className="flex-1 py-2 px-3 rounded-[10px] bg-[#111923] border border-white/[0.08] text-xs font-medium text-[#F0F4F8] hover:border-[#65E6B2]/50"
                >
                  Inspect {event.traderHandle}
                </button>
              </div>
              {event.sourceUrl && (
                <div className="pt-2 text-[11px] text-[#596777] flex items-center gap-1.5">
                  <ExternalLink className="h-3 w-3" />
                  <span className="truncate font-mono">{event.sourceUrl}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
