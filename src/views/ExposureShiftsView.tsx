import { useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ExposureEvent, ExposureSnapshot, Timeframe } from '../types/exposure';
import {
  DATA_UNAVAILABLE,
  formatPrice,
  formatRelativeTime,
  formatUsdCompact,
  provenanceLabel,
} from '../utils/formatters';
import { DataTransparencyBar } from '../components/DataTransparencyBar';

interface ExposureShiftsViewProps {
  snapshot: ExposureSnapshot;
  timeframe: Timeframe;
  onTimeframeChange: (tf: Timeframe) => void;
  onSelectEvent: (eventId: string) => void;
  onSelectAsset: (assetId: string) => void;
  onSelectTrader: (traderId: string) => void;
}

const TIMEFRAMES: Timeframe[] = ['1H', '4H', '24H', '7D', '30D'];
const ACTION_FILTERS: Array<'ALL' | ExposureEvent['actionType']> = [
  'ALL',
  'OPEN',
  'INCREASE',
  'REDUCE',
  'CLOSE',
  'REVERSAL',
];

export function ExposureShiftsView({
  snapshot,
  timeframe,
  onTimeframeChange,
  onSelectEvent,
  onSelectAsset,
  onSelectTrader,
}: ExposureShiftsViewProps) {
  const [actionFilter, setActionFilter] = useState<'ALL' | ExposureEvent['actionType']>('ALL');

  const filteredEvents = snapshot.events.filter((e) =>
    actionFilter === 'ALL' ? true : e.actionType === actionFilter,
  );

  return (
    <div className="space-y-7">
      {/* Header + Timeframe Filter */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h1 className="font-display text-2xl lg:text-[26px] font-medium tracking-tight text-[#F0F4F8] text-balance">
            Exposure Shifts
          </h1>
          <p className="text-[13.5px] text-[#8996A5]">
            Track how the positioning landscape changes over time across long, short, and lifecycle events.
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-[10px] bg-[#0D131B] border border-white/[0.07] self-start md:self-auto">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => onTimeframeChange(tf)}
              className={`px-3 py-1.5 rounded-[7px] font-mono text-xs font-medium transition-colors whitespace-nowrap ${
                timeframe === tf
                  ? 'bg-[#17222E] text-[#65E6B2]'
                  : 'text-[#8996A5] hover:text-[#F0F4F8]'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      {/* Main Time-Series Chart */}
      <section className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-5 lg:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-[15px] font-medium text-[#F0F4F8]">
              Aggregated Long, Short & Net Directional Positioning
            </h2>
            <p className="text-xs text-[#8996A5]">
              Platform-calculated trajectory of active positions and participating traders ({timeframe})
            </p>
          </div>
          <span className="font-mono text-[11px] text-[#596777]">
            {snapshot.apiStatus.mode === 'demo_preview'
              ? 'Demo Preview Series'
              : 'Calculated from Centaur Timestamps'}
          </span>
        </div>

        {snapshot.shiftSeries.length === 0 ? (
          <div className="h-56 flex items-center justify-center text-xs text-[#596777]">
            {DATA_UNAVAILABLE} — Time-series requires retrieved Centaur position timestamps.
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={snapshot.shiftSeries} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#8996A5', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  stroke="rgba(255,255,255,0.1)"
                />
                <YAxis
                  tick={{ fill: '#8996A5', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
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
                <Legend wrapperStyle={{ fontSize: '12px', color: '#8996A5' }} />
                <Area
                  type="monotone"
                  dataKey="longExposureCount"
                  name="Long Positions"
                  stroke="#65E6B2"
                  fill="rgba(101, 230, 178, 0.14)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="shortExposureCount"
                  name="Short Positions"
                  stroke="#F16D79"
                  fill="rgba(241, 109, 121, 0.14)"
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="netDirectionalCount"
                  name="Net Directional"
                  stroke="#65B8FF"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="activeTraders"
                  name="Active Traders"
                  stroke="#F4B860"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Secondary Chart: Lifecycle Action Velocity */}
      <section className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-5 lg:p-6 space-y-4">
        <div>
          <h2 className="font-display text-[15px] font-medium text-[#F0F4F8]">
            Position Lifecycle Activity (Openings, Additions, Reductions, Closures)
          </h2>
          <p className="text-xs text-[#8996A5]">Discrete trade events recorded per interval</p>
        </div>
        {snapshot.shiftSeries.length === 0 ? (
          <div className="h-44 flex items-center justify-center text-xs text-[#596777]">
            {DATA_UNAVAILABLE}
          </div>
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={snapshot.shiftSeries} margin={{ top: 6, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#8996A5', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  stroke="rgba(255,255,255,0.1)"
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#8996A5', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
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
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="openings" name="Openings" stackId="a" fill="#65E6B2" />
                <Bar dataKey="increases" name="Additions" stackId="a" fill="#65B8FF" />
                <Bar dataKey="reductions" name="Reductions" stackId="a" fill="#F4B860" />
                <Bar dataKey="closures" name="Closures / Reversals" stackId="a" fill="#F16D79" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Historical Event Timeline */}
      <section className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-5 lg:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[15px] font-medium text-[#F0F4F8]">
              Historical Exposure Event Timeline
            </h2>
            <p className="text-xs text-[#8996A5]">
              Recorded trade lifecycle actions vs calculated directional impact. Click any event for source details.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-[10px] bg-[#0D131B] border border-white/[0.07]">
            {ACTION_FILTERS.map((act) => (
              <button
                key={act}
                type="button"
                onClick={() => setActionFilter(act)}
                className={`px-2.5 py-1 rounded-[6px] font-mono text-[11px] font-medium transition-colors whitespace-nowrap ${
                  actionFilter === act
                    ? 'bg-[#17222E] text-[#F0F4F8]'
                    : 'text-[#8996A5] hover:text-[#F0F4F8]'
                }`}
              >
                {act}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {filteredEvents.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#596777]">
              {snapshot.events.length === 0
                ? `${DATA_UNAVAILABLE} — No lifecycle events retrieved from GET /v2/events.`
                : 'No lifecycle events match the selected filter in this timeframe.'}
            </div>
          ) : (
            filteredEvents.map((ev) => {
              const actionColor =
                ev.actionType === 'OPEN' || ev.actionType === 'INCREASE'
                  ? 'text-[#65E6B2]'
                  : ev.actionType === 'REVERSAL'
                    ? 'text-[#F4B860]'
                    : 'text-[#F16D79]';

              return (
                <div
                  key={ev.id}
                  onClick={() => onSelectEvent(ev.id)}
                  className="py-4 px-2 -mx-2 rounded-lg hover:bg-[#17222E]/45 cursor-pointer transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`font-mono font-medium ${actionColor}`}>
                        {ev.actionType}
                      </span>
                      {ev.rawEventType && ev.rawEventType.toUpperCase() !== ev.actionType && (
                        <span className="font-mono text-[11px] text-[#596777]">
                          ({ev.rawEventType})
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectAsset(ev.assetId);
                        }}
                        className="font-mono font-medium text-[#F0F4F8] hover:text-[#65B8FF]"
                      >
                        {ev.assetSymbol} ({ev.direction.toUpperCase()})
                      </button>
                      <span className="text-[#596777]">·</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectTrader(ev.traderId);
                        }}
                        className="font-mono text-[#65B8FF] hover:underline"
                      >
                        {ev.traderHandle}
                      </button>
                      <span className="text-[#596777]">·</span>
                      <span className="text-[11px] text-[#596777]">
                        {provenanceLabel(ev.provenance)}
                      </span>
                      {ev.impliedFlag && (
                        <>
                          <span className="text-[#596777]">·</span>
                          <span className="text-[11px] text-[#F4B860]">Implied disclosure</span>
                        </>
                      )}
                      {ev.lateFlag && (
                        <>
                          <span className="text-[#596777]">·</span>
                          <span className="text-[11px] text-[#F4B860]">Late report</span>
                        </>
                      )}
                    </div>

                    <p className="text-[13.5px] text-[#F0F4F8]">{ev.summary}</p>
                    {ev.rawExcerpt && (
                      <p className="text-xs text-[#8996A5] truncate">
                        Source excerpt: &ldquo;{ev.rawExcerpt}&rdquo;
                      </p>
                    )}
                  </div>

                  <div className="flex lg:flex-col items-center lg:items-end justify-between gap-2 shrink-0 font-mono text-xs">
                    <span className="text-[#F0F4F8]">
                      {formatPrice(ev.price)} · {formatUsdCompact(ev.sizeDeltaUsd)}
                    </span>
                    <span className="text-[#596777]">
                      {formatRelativeTime(ev.timestamp)} · {ev.platform}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      <DataTransparencyBar
        snapshot={snapshot}
        sectionTitle="Exposure Shifts & Lifecycle Timeline"
        methodology="Combines timestamped Centaur /v2/events lifecycle transitions with active/closed position windows to chart directional shifts."
      />
    </div>
  );
}
