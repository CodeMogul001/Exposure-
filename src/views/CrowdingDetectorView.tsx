import { useState } from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CrowdingMetric, ExposureSnapshot, Timeframe } from '../types/exposure';
import { DATA_UNAVAILABLE, formatUsdCompact } from '../utils/formatters';
import { DataTransparencyBar } from '../components/DataTransparencyBar';

interface CrowdingDetectorViewProps {
  snapshot: ExposureSnapshot;
  timeframe: Timeframe;
  onSelectAsset: (assetId: string) => void;
  onSelectTrader: (traderId: string) => void;
}

export function CrowdingDetectorView({
  snapshot,
  timeframe,
  onSelectAsset,
  onSelectTrader,
}: CrowdingDetectorViewProps) {
  const [selectedMetric, setSelectedMetric] = useState<CrowdingMetric | null>(
    snapshot.crowding[0] ?? null,
  );
  const [directionFilter, setDirectionFilter] = useState<'all' | 'Long' | 'Short'>('all');

  const activeMetric =
    snapshot.crowding.find((c) => c.assetId === selectedMetric?.assetId) ??
    snapshot.crowding[0] ??
    null;

  const filteredCrowding = snapshot.crowding.filter((c) =>
    directionFilter === 'all' ? true : c.crowdDirection === directionFilter,
  );

  const alerts = snapshot.crowding.filter((c) => c.alertMessage !== null);

  const chartData = snapshot.crowding.slice(0, 8).map((c) => ({
    symbol: c.assetSymbol,
    longPct: c.longPct,
    shortPct: c.shortPct,
    score: c.score,
  }));

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h1 className="font-display text-2xl lg:text-[26px] font-medium tracking-tight text-[#F0F4F8] text-balance">
            Market Crowding
          </h1>
          <p className="text-[13.5px] text-[#8996A5]">
            Discover where trading conviction is becoming concentrated across tracked traders ({timeframe} horizon).
          </p>
        </div>

        <div className="flex items-center p-1 rounded-[10px] bg-[#0D131B] border border-white/[0.07] self-start md:self-auto">
          {(['all', 'Long', 'Short'] as const).map((dir) => (
            <button
              key={dir}
              type="button"
              onClick={() => setDirectionFilter(dir)}
              className={`px-3 py-1.5 rounded-[7px] text-xs font-medium transition-colors whitespace-nowrap ${
                directionFilter === dir
                  ? 'bg-[#17222E] text-[#F0F4F8]'
                  : 'text-[#8996A5] hover:text-[#F0F4F8]'
              }`}
            >
              {dir === 'all' ? 'All Directions' : `${dir} Crowded`}
            </button>
          ))}
        </div>
      </div>

      {/* Product-defined Threshold Key */}
      <div className="rounded-[12px] bg-[#0D131B] border border-white/[0.07] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-[#8996A5] font-medium">Product-defined crowding thresholds:</span>
          <span className="font-mono text-[#65E6B2]">0–24 Low</span>
          <span className="font-mono text-[#65B8FF]">25–49 Moderate</span>
          <span className="font-mono text-[#F4B860]">50–74 Elevated</span>
          <span className="font-mono text-[#F16D79]">75–100 Highly Concentrated</span>
        </div>
        <span className="text-[11.5px] text-[#596777]">
          High trader count alone never triggers an elevated score without directional consensus.
        </span>
      </div>

      {/* Active Crowding Alerts */}
      {alerts.length > 0 && (
        <section aria-label="Crowding Alerts" className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {alerts.map((alert) => {
            const isCritical = alert.score >= 75;
            return (
              <button
                key={alert.assetId}
                type="button"
                onClick={() => setSelectedMetric(alert)}
                className={`text-left rounded-[14px] bg-[#111923] border p-4 space-y-2.5 transition-colors ${
                  activeMetric?.assetId === alert.assetId
                    ? 'border-[#F4B860]/60'
                    : 'border-white/[0.07] hover:border-white/[0.18]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-mono text-sm font-medium text-[#F0F4F8]">
                    <AlertTriangle
                      className={`h-4 w-4 ${isCritical ? 'text-[#F16D79]' : 'text-[#F4B860]'}`}
                    />
                    {alert.assetSymbol} · {alert.crowdDirection}
                  </span>
                  <span
                    className={`font-mono text-sm font-medium ${
                      isCritical ? 'text-[#F16D79]' : 'text-[#F4B860]'
                    }`}
                  >
                    {alert.score}/100
                  </span>
                </div>
                <p className="text-xs text-[#8996A5] leading-relaxed">{alert.alertMessage}</p>
                <div className="flex items-center justify-between text-[11.5px] font-mono text-[#596777] pt-1 border-t border-white/[0.06]">
                  <span>
                    {alert.activeTraders} traders ({alert.longTraders}L / {alert.shortTraders}S)
                  </span>
                  <span>
                    Δ{' '}
                    {alert.scoreChangeWindow !== null
                      ? `${alert.scoreChangeWindow > 0 ? '+' : ''}${alert.scoreChangeWindow} pts`
                      : DATA_UNAVAILABLE}
                  </span>
                </div>
              </button>
            );
          })}
        </section>
      )}

      {/* Main Split: Asset Crowding Table + Transparent Score Decomposition */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 space-y-6">
          <div className="rounded-[16px] bg-[#111923] border border-white/[0.07] overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
              <h2 className="font-display text-[15px] font-medium text-[#F0F4F8]">
                Asset Crowding Rankings
              </h2>
              <span className="font-mono text-xs text-[#596777]">
                Click any row to inspect score components
              </span>
            </div>

            {filteredCrowding.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#596777]">
                {DATA_UNAVAILABLE} — No active asset positions match the selected filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/[0.07] text-[11.5px] text-[#596777]">
                      <th className="py-3 px-4 font-medium">Asset</th>
                      <th className="py-3 px-3 font-medium">Direction</th>
                      <th className="py-3 px-3 font-medium text-right">Traders</th>
                      <th className="py-3 px-3 font-medium">Long / Short Split</th>
                      <th className="py-3 px-4 font-medium text-right">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] text-xs">
                    {filteredCrowding.map((item) => {
                      const selected = activeMetric?.assetId === item.assetId;
                      const scoreColor =
                        item.score >= 75
                          ? 'text-[#F16D79]'
                          : item.score >= 50
                            ? 'text-[#F4B860]'
                            : item.score >= 25
                              ? 'text-[#65B8FF]'
                              : 'text-[#65E6B2]';
                      return (
                        <tr
                          key={item.assetId}
                          onClick={() => setSelectedMetric(item)}
                          className={`cursor-pointer transition-colors ${
                            selected ? 'bg-[#17222E]' : 'hover:bg-[#17222E]/50'
                          }`}
                        >
                          <td className="py-3 px-4">
                            <div className="font-mono font-medium text-[#F0F4F8]">
                              {item.assetSymbol}
                            </div>
                            <div className="text-[11px] text-[#8996A5]">{item.sectorName}</div>
                          </td>
                          <td className="py-3 px-3 font-mono">
                            <span
                              className={
                                item.crowdDirection === 'Long'
                                  ? 'text-[#65E6B2]'
                                  : item.crowdDirection === 'Short'
                                    ? 'text-[#F16D79]'
                                    : 'text-[#8996A5]'
                              }
                            >
                              {item.crowdDirection}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-[#F0F4F8]">
                            {item.activeTraders}
                          </td>
                          <td className="py-3 px-3 min-w-[140px]">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-1.5 rounded-full bg-[#0D131B] overflow-hidden flex">
                                <div
                                  className="bg-[#65E6B2]"
                                  style={{ width: `${item.longPct}%` }}
                                />
                                <div
                                  className="bg-[#F16D79]"
                                  style={{ width: `${item.shortPct}%` }}
                                />
                              </div>
                              <span className="font-mono text-[11px] text-[#8996A5] w-14 text-right">
                                {item.longPct}/{item.shortPct}
                              </span>
                            </div>
                          </td>
                          <td className={`py-3 px-4 text-right font-mono font-medium ${scoreColor}`}>
                            {item.score}/100
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Directional Skew Chart */}
          <div className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-5 space-y-4">
            <div>
              <h2 className="font-display text-[15px] font-medium text-[#F0F4F8]">
                Long vs Short Concentration (%)
              </h2>
              <p className="text-xs text-[#8996A5]">
                Directional skew across top monitored assets
              </p>
            </div>
            {chartData.length === 0 ? (
              <div className="h-48 flex items-center justify-center text-xs text-[#596777]">
                {DATA_UNAVAILABLE}
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} layout="vertical" margin={{ left: 8, right: 16 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.06)" horizontal={false} />
                    <XAxis
                      type="number"
                      domain={[0, 100]}
                      tick={{ fill: '#8996A5', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                      stroke="rgba(255,255,255,0.1)"
                    />
                    <YAxis
                      dataKey="symbol"
                      type="category"
                      width={56}
                      tick={{ fill: '#F0F4F8', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                      stroke="rgba(255,255,255,0.1)"
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#111923',
                        borderColor: 'rgba(255,255,255,0.12)',
                        borderRadius: '10px',
                        fontSize: '12px',
                        fontFamily: 'IBM Plex Mono',
                        color: '#F0F4F8',
                      }}
                    />
                    <Bar dataKey="longPct" name="Long %" stackId="dir" fill="#65E6B2" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="shortPct" name="Short %" stackId="dir" fill="#F16D79" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {/* Right: Transparent Scoring Model Decomposition */}
        <aside className="xl:col-span-5 rounded-[16px] bg-[#111923] border border-white/[0.07] p-5 space-y-5">
          {activeMetric ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="font-mono text-[11px] text-[#65B8FF] uppercase">
                    Transparent Crowding Decomposition
                  </span>
                  <h2 className="text-lg font-medium text-[#F0F4F8] mt-0.5">
                    {activeMetric.assetSymbol} · {activeMetric.assetName}
                  </h2>
                  <p className="text-xs text-[#8996A5] mt-0.5">
                    {activeMetric.category} ({activeMetric.crowdDirection} skew)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectAsset(activeMetric.assetId)}
                  className="px-2.5 py-1.5 rounded-[8px] bg-[#17222E] border border-white/[0.08] text-xs font-medium text-[#65B8FF] hover:border-[#65B8FF]/40 whitespace-nowrap"
                >
                  Open Asset
                </button>
              </div>

              {/* Score Breakdown Bars */}
              <div className="space-y-3 border-t border-white/[0.07] pt-4">
                {[
                  {
                    label: 'Trader Participation',
                    val: activeMetric.components.traderParticipation,
                    max: 25,
                    desc: `${activeMetric.activeTraders} active traders participating`,
                  },
                  {
                    label: 'Directional Agreement',
                    val: activeMetric.components.directionalAgreement,
                    max: 30,
                    desc: `${Math.max(activeMetric.longPct, activeMetric.shortPct)}% positioned ${activeMetric.crowdDirection.toLowerCase()}`,
                  },
                  {
                    label: 'Relative Position Size',
                    val: activeMetric.components.relativeWeight,
                    max: 20,
                    desc:
                      activeMetric.components.relativeWeight === null
                        ? `${DATA_UNAVAILABLE} — insufficient notional weight disclosures`
                        : 'Weighted share of disclosed cohort notional',
                  },
                  {
                    label: 'Top-Trader Concentration',
                    val: activeMetric.components.topTraderConcentration,
                    max: 15,
                    desc: 'Participation among top-5 ranked tracked traders',
                  },
                  {
                    label: 'Historical Crowding Shift',
                    val: activeMetric.components.historicalShift,
                    max: 10,
                    desc: 'Net recent position openings & additions',
                  },
                ].map((comp) => {
                  const pct =
                    comp.val !== null ? Math.round((comp.val / comp.max) * 100) : 0;
                  return (
                    <div key={comp.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#F0F4F8]">{comp.label}</span>
                        <span className="font-mono text-[#8996A5]">
                          {comp.val !== null ? `${comp.val} / ${comp.max}` : DATA_UNAVAILABLE}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#0D131B] overflow-hidden">
                        <div
                          className={`h-full ${
                            comp.val === null ? 'bg-[#596777]/40' : 'bg-[#65B8FF]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-[#596777]">{comp.desc}</p>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-[10px] bg-[#0D131B] border border-white/[0.06] p-3 text-[11.5px] text-[#8996A5] leading-relaxed">
                {activeMetric.methodologyNote}
              </div>

              {activeMetric.unavailableComponents.length > 0 && (
                <div className="rounded-[10px] bg-[#0D131B] border border-white/[0.07] p-3 flex items-start gap-2 text-xs text-[#8996A5]">
                  <Info className="h-4 w-4 text-[#65B8FF] shrink-0 mt-0.5" />
                  <span>{activeMetric.unavailableComponents[0]}</span>
                </div>
              )}

              {/* Contributing Traders */}
              <div className="border-t border-white/[0.07] pt-4 space-y-2.5">
                <p className="text-xs font-medium text-[#F0F4F8]">
                  Top Contributors ({activeMetric.contributingTraders.length})
                </p>
                <div className="divide-y divide-white/[0.06] max-h-64 overflow-y-auto">
                  {activeMetric.contributingTraders.map((ct) => (
                    <button
                      key={ct.traderId}
                      type="button"
                      onClick={() => onSelectTrader(ct.traderId)}
                      className="w-full py-2.5 px-2 -mx-2 rounded-lg hover:bg-[#17222E]/60 flex items-center justify-between text-xs text-left transition-colors"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[#596777]">
                          {ct.rank ? `#${ct.rank}` : '—'}
                        </span>
                        <span className="font-mono font-medium text-[#F0F4F8]">
                          {ct.handle}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 font-mono">
                        <span
                          className={
                            ct.direction === 'long' ? 'text-[#65E6B2]' : 'text-[#F16D79]'
                          }
                        >
                          {ct.direction.toUpperCase()}
                        </span>
                        <span className="text-[#8996A5] text-right">
                          {formatUsdCompact(ct.notionalWeightUsd)}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-xs text-[#596777]">
              {DATA_UNAVAILABLE} — Select an asset once live positions load to inspect its crowding decomposition.
            </div>
          )}
        </aside>
      </div>

      <DataTransparencyBar
        snapshot={snapshot}
        sectionTitle="Crowding Detector Scoring Engine"
        methodology="Normalizes trader participation, directional agreement, top-ranked concentration, and lifecycle momentum onto a 0–100 scale. Re-normalizes transparently when notional weights are undisclosed."
      />
    </div>
  );
}
