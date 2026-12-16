import { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  ChevronRight,
  Network,
} from 'lucide-react';
import type { ExposureSnapshot, GraphNode, Timeframe } from '../types/exposure';
import {
  DATA_UNAVAILABLE,
  formatPct,
  formatRelativeTime,
  formatUsdCompact,
} from '../utils/formatters';
import { NetworkGraphCanvas } from '../components/NetworkGraphCanvas';
import { DataTransparencyBar } from '../components/DataTransparencyBar';
import type { NavSection } from '../components/Sidebar';

interface OverviewViewProps {
  snapshot: ExposureSnapshot;
  timeframe: Timeframe;
  onTimeframeChange: (tf: Timeframe) => void;
  onSelectAsset: (assetId: string) => void;
  onSelectTrader: (traderId: string) => void;
  onSelectSector: (sectorId: string) => void;
  onSelectEvent: (eventId: string) => void;
  onNavigate: (section: NavSection) => void;
}

const TIMEFRAMES: Timeframe[] = ['1H', '4H', '24H', '7D', '30D'];

function MiniSparkline({ values, tone }: { values: number[]; tone: string }) {
  if (!values || values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const w = 68;
  const h = 22;
  const points = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - ((v - min) / range) * (h - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const stroke =
    tone === 'emerald'
      ? '#65E6B2'
      : tone === 'amber'
        ? '#F4B860'
        : tone === 'red'
          ? '#F16D79'
          : '#65B8FF';

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="shrink-0">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

export function OverviewView({
  snapshot,
  timeframe,
  onTimeframeChange,
  onSelectAsset,
  onSelectTrader,
  onSelectSector,
  onSelectEvent,
  onNavigate,
}: OverviewViewProps) {
  const [sectorFilter, setSectorFilter] = useState('all');
  const [assetFilter, setAssetFilter] = useState('all');
  const [traderFilter, setTraderFilter] = useState('all');
  const [directionFilter, setDirectionFilter] = useState<'all' | 'long' | 'short'>('all');

  const handleGraphNodeClick = (node: GraphNode) => {
    if (node.kind === 'asset') onSelectAsset(node.id);
    else if (node.kind === 'trader') onSelectTrader(node.id);
    else onSelectSector(node.id);
  };

  return (
    <div className="space-y-7">
      {/* Header + Timeframe Selector */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h1 className="font-display text-2xl lg:text-[26px] font-medium tracking-tight text-[#F0F4F8] text-balance">
            Market Exposure Overview
          </h1>
          <p className="text-[13.5px] text-[#8996A5]">
            Understand where verified traders are positioned and where hidden market risks are building.
          </p>
        </div>

        <div
          className="inline-flex items-center p-1 rounded-[10px] bg-[#0D131B] border border-white/[0.07] self-start md:self-auto"
          role="group"
          aria-label="Timeframe selector"
        >
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => onTimeframeChange(tf)}
              className={`px-3 py-1.5 rounded-[7px] font-mono text-xs font-medium transition-colors whitespace-nowrap ${
                timeframe === tf
                  ? 'bg-[#17222E] text-[#65E6B2] border border-white/[0.08]'
                  : 'text-[#8996A5] hover:text-[#F0F4F8] border border-transparent'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      {/* 5 Summary Metric Cards */}
      <section aria-label="Key exposure metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {snapshot.summaryCards.map((card) => {
          const isUnavailable = card.value === DATA_UNAVAILABLE;
          return (
            <div
              key={card.id}
              title={card.unavailableReason || card.methodology}
              className="rounded-[14px] bg-[#111923] border border-white/[0.07] p-4 flex flex-col justify-between gap-3 hover:border-white/[0.12] transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[12.5px] font-medium text-[#8996A5] leading-snug">
                  {card.label}
                </span>
                <MiniSparkline values={card.sparkline} tone={card.tone} />
              </div>

              <div className="space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className={`font-mono font-medium tabular-nums ${
                      isUnavailable
                        ? 'text-sm text-[#596777]'
                        : 'text-[21px] text-[#F0F4F8]'
                    }`}
                  >
                    {card.value}
                  </span>
                  {card.changePct !== null && (
                    <span
                      className={`font-mono text-xs flex items-center gap-0.5 ${
                        card.changePct >= 0 ? 'text-[#65E6B2]' : 'text-[#F16D79]'
                      }`}
                    >
                      {card.changePct >= 0 ? (
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      ) : (
                        <ArrowDownRight className="h-3.5 w-3.5" />
                      )}
                      {formatPct(card.changePct)}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#596777] font-mono">{card.changeLabel}</p>
              </div>

              <p className="text-xs text-[#8996A5] border-t border-white/[0.06] pt-2.5 leading-snug">
                {card.description}
              </p>
            </div>
          );
        })}
      </section>

      {/* Main Focal Visualization: Where the Market Is Concentrated */}
      <section className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-5 lg:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[17px] font-medium text-[#F0F4F8]">
              Where the Market Is Concentrated
            </h2>
            <p className="text-xs text-[#8996A5] mt-0.5">
              Interactive exposure network linking tracked traders, active assets, and explicit underlying market factors.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('graph')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-[#17222E] border border-white/[0.08] text-xs font-medium text-[#65B8FF] hover:border-[#65B8FF]/40 transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            <Network className="h-3.5 w-3.5" />
            <span>Open Full Exposure Graph</span>
          </button>
        </div>

        <NetworkGraphCanvas
          graph={snapshot.graph}
          sectors={snapshot.sectors}
          onSelectNode={handleGraphNodeClick}
          heightClass="h-[430px]"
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
          sectionTitle="Overview Exposure Network & Metrics"
          methodology="Aggregates open position counts, directional distributions, and factor memberships directly from retrieved Centaur v2 records."
        />
      </section>

      {/* Secondary Dashboard Sections: 2x2 Analytical Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Top Concentrated Assets */}
        <section className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-[15px] font-medium text-[#F0F4F8]">
                Top Concentrated Assets
              </h2>
              <p className="text-xs text-[#8996A5]">Highest aggregated trader participation and crowding</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('crowding')}
              className="text-xs text-[#65B8FF] hover:underline flex items-center gap-1 whitespace-nowrap"
            >
              <span>Crowding Detector</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {snapshot.topConcentratedAssets.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#596777]">
              {DATA_UNAVAILABLE} — No active asset positions retrieved in current window.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {snapshot.topConcentratedAssets.map((item) => {
                const longShare =
                  item.activePositions > 0
                    ? Math.round((item.longPositions / item.activePositions) * 100)
                    : 50;
                return (
                  <button
                    key={item.assetId}
                    type="button"
                    onClick={() => onSelectAsset(item.assetId)}
                    className="w-full py-3 flex items-center justify-between gap-4 hover:bg-[#17222E]/50 px-2 -mx-2 rounded-lg text-left transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-medium text-[#F0F4F8]">
                          {item.symbol}
                        </span>
                        <span className="text-xs text-[#8996A5] truncate">{item.sectorName}</span>
                      </div>
                      <div className="flex items-center gap-2 mt-1 text-[11.5px] font-mono text-[#596777]">
                        <span>{item.uniqueTraders} traders</span>
                        <span>·</span>
                        <span className="text-[#65E6B2]">{item.longPositions}L</span>
                        <span>/</span>
                        <span className="text-[#F16D79]">{item.shortPositions}S</span>
                        <span>·</span>
                        <span>{formatUsdCompact(item.aggregateExposureUsd)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="hidden sm:block w-20 h-1.5 rounded-full bg-[#17222E] overflow-hidden">
                        <div className="h-full bg-[#65E6B2]" style={{ width: `${longShare}%` }} />
                      </div>
                      <span
                        className={`font-mono text-xs font-medium w-12 text-right ${
                          item.crowdingScore >= 75
                            ? 'text-[#F16D79]'
                            : item.crowdingScore >= 50
                              ? 'text-[#F4B860]'
                              : 'text-[#65E6B2]'
                        }`}
                      >
                        {item.crowdingScore}/100
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* 2. Largest Exposure Changes */}
        <section className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-[15px] font-medium text-[#F0F4F8]">
                Largest Exposure Changes
              </h2>
              <p className="text-xs text-[#8996A5]">Biggest collective increases and unwinds ({timeframe})</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('shifts')}
              className="text-xs text-[#65B8FF] hover:underline flex items-center gap-1 whitespace-nowrap"
            >
              <span>Shift History</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {snapshot.largestExposureChanges.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#596777]">
              {DATA_UNAVAILABLE} — No timestamped exposure deltas detected in this window.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {snapshot.largestExposureChanges.map((item) => {
                const delta = item.exposureChangePct ?? 0;
                const isPositive = delta >= 0;
                return (
                  <button
                    key={item.assetId}
                    type="button"
                    onClick={() => onSelectAsset(item.assetId)}
                    className="w-full py-3 flex items-center justify-between gap-4 hover:bg-[#17222E]/50 px-2 -mx-2 rounded-lg text-left transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-medium text-[#F0F4F8]">
                          {item.symbol}
                        </span>
                        <span className="text-xs text-[#8996A5] truncate">{item.name}</span>
                      </div>
                      <p className="text-[11.5px] text-[#596777] mt-1">
                        {item.activePositions} active · {item.sectorName}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`font-mono text-sm font-medium flex items-center justify-end gap-1 ${
                          isPositive ? 'text-[#65E6B2]' : 'text-[#F16D79]'
                        }`}
                      >
                        {isPositive ? (
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        ) : (
                          <ArrowDownRight className="h-3.5 w-3.5" />
                        )}
                        {formatPct(delta)}
                      </div>
                      <p className="font-mono text-[11px] text-[#596777]">Net flow index</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* 3. Notable Trader Activity */}
        <section className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-[15px] font-medium text-[#F0F4F8]">
                Notable Trader Activity
              </h2>
              <p className="text-xs text-[#8996A5]">Live lifecycle events (open, increase, reduce, close)</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('traders')}
              className="text-xs text-[#65B8FF] hover:underline flex items-center gap-1 whitespace-nowrap"
            >
              <span>Trader Profiles</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {snapshot.events.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#596777]">
              {DATA_UNAVAILABLE} — No lifecycle events retrieved from /v2/events.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {snapshot.events.slice(0, 6).map((ev) => {
                const actionColor =
                  ev.actionType === 'OPEN' || ev.actionType === 'INCREASE'
                    ? 'text-[#65E6B2]'
                    : ev.actionType === 'REVERSAL'
                      ? 'text-[#F4B860]'
                      : 'text-[#F16D79]';
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onSelectEvent(ev.id)}
                    className="w-full py-3 flex items-start justify-between gap-3 hover:bg-[#17222E]/50 px-2 -mx-2 rounded-lg text-left transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className={`font-mono font-medium ${actionColor}`}>
                          {ev.actionType}
                        </span>
                        <span className="font-mono text-[#F0F4F8]">{ev.assetSymbol}</span>
                        <span className="text-[#596777]">·</span>
                        <span className="font-mono text-[#65B8FF] truncate">{ev.traderHandle}</span>
                      </div>
                      <p className="text-xs text-[#8996A5] truncate">{ev.summary}</p>
                    </div>
                    <span className="font-mono text-[11px] text-[#596777] shrink-0">
                      {formatRelativeTime(ev.timestamp)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* 4. Emerging Risk Alerts */}
        <section className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-[15px] font-medium text-[#F0F4F8]">
                Emerging Risk Alerts
              </h2>
              <p className="text-xs text-[#8996A5]">Concentration, shared-factor, and crowding warnings</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('risk')}
              className="text-xs text-[#65B8FF] hover:underline flex items-center gap-1 whitespace-nowrap"
            >
              <span>Risk Intelligence</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {snapshot.riskFindings.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#596777]">
              {DATA_UNAVAILABLE} — Risk intelligence alerts require active position telemetry.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {snapshot.riskFindings.slice(0, 5).map((finding) => {
                const sevColor =
                  finding.severity === 'critical'
                    ? 'text-[#F16D79]'
                    : finding.severity === 'elevated'
                      ? 'text-[#F4B860]'
                      : 'text-[#65B8FF]';
                return (
                  <button
                    key={finding.id}
                    type="button"
                    onClick={() => onNavigate(finding.evidenceView)}
                    className="w-full py-3 flex items-start gap-3 hover:bg-[#17222E]/50 px-2 -mx-2 rounded-lg text-left transition-colors"
                  >
                    <AlertTriangle className={`h-4 w-4 mt-0.5 shrink-0 ${sevColor}`} />
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className={`font-medium ${sevColor}`}>{finding.category}</span>
                        <span className="text-[#596777]">·</span>
                        <span className="font-mono text-[#8996A5]">
                          {finding.relevantAssets.join(', ')}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-[#F0F4F8] leading-snug">
                        {finding.title}
                      </p>
                      <p className="text-xs text-[#8996A5] line-clamp-2">{finding.summary}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
