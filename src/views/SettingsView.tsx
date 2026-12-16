import { Database, FlaskConical, RefreshCw, ShieldCheck, WifiOff } from 'lucide-react';
import type { ConnectionState, ExposureSnapshot } from '../types/exposure';
import { connectionStateMeta, formatTimestampShort } from '../utils/formatters';

interface SettingsViewProps {
  snapshot: ExposureSnapshot;
  connectionState: ConnectionState;
  lastSuccessfulSync: string | null;
  demoPreview: boolean;
  onToggleDemoPreview: (enabled: boolean) => void;
  onRefresh: () => void;
  loading: boolean;
}

export function SettingsView({
  snapshot,
  connectionState,
  lastSuccessfulSync,
  demoPreview,
  onToggleDemoPreview,
  onRefresh,
  loading,
}: SettingsViewProps) {
  const { apiStatus, audit, dataLimitations } = snapshot;
  const stateMeta = connectionStateMeta(connectionState);
  const isDemo = apiStatus.mode === 'demo_preview';

  const HeaderIcon = isDemo
    ? FlaskConical
    : connectionState === 'CONNECTED'
      ? Database
      : WifiOff;

  return (
    <div className="space-y-7 max-w-4xl">
      <div className="space-y-1">
        <h1 className="font-display text-2xl lg:text-[26px] font-medium tracking-tight text-[#F0F4F8]">
          Settings & Data Provenance
        </h1>
        <p className="text-[13.5px] text-[#8996A5]">
          Inspect Centaur API v2 connection diagnostics, server-side secret isolation, and analytical methodology.
        </p>
      </div>

      {/* Data Source & Connection Status */}
      <section className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <HeaderIcon
              className={`h-5 w-5 ${isDemo ? 'text-[#F4B860]' : stateMeta.colorClass}`}
            />
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="font-display text-[16px] font-medium text-[#F0F4F8]">
                  {isDemo
                    ? 'Demo Preview Dataset Active'
                    : connectionState === 'CONNECTED'
                      ? 'Connected to Centaur Trading Intelligence API'
                      : connectionState === 'STALE'
                        ? 'Centaur Live Cache Stale (Retaining Last Sync)'
                        : connectionState === 'SYNCING'
                          ? 'Synchronizing Centaur Telemetry'
                          : 'Centaur API Disconnected'}
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-[6px] border font-mono text-[10.5px] font-medium ${stateMeta.bgClass} ${stateMeta.borderClass} ${stateMeta.colorClass}`}
                >
                  {isDemo ? 'DEMO PREVIEW' : stateMeta.label}
                </span>
              </div>
              <p className="text-xs text-[#8996A5] mt-0.5">{apiStatus.provider}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {(!apiStatus.credentialsConfigured || demoPreview) && (
              <button
                type="button"
                onClick={() => onToggleDemoPreview(!demoPreview)}
                className={`px-3.5 py-2 rounded-[10px] border text-xs font-medium transition-colors ${
                  demoPreview
                    ? 'bg-[#17222E] border-white/[0.12] text-[#F0F4F8] hover:border-[#65E6B2]/45'
                    : 'bg-[#F4B860]/10 border-[#F4B860]/30 text-[#F4B860] hover:bg-[#F4B860]/15'
                }`}
              >
                {demoPreview ? 'Exit Demo Preview' : 'Preview Demo Dataset'}
              </button>
            )}

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#17222E] border border-white/[0.08] text-xs font-medium text-[#F0F4F8] hover:border-[#65E6B2]/45 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-[#65B8FF]' : ''}`} />
              <span>{loading ? 'Syncing...' : 'Re-sync Live Source'}</span>
            </button>
          </div>
        </div>

        <p className="text-xs text-[#8996A5] leading-relaxed rounded-[10px] bg-[#0D131B] border border-white/[0.07] p-3.5">
          {apiStatus.notice}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-[10px] bg-[#0D131B] border border-white/[0.07] p-3.5">
            <span className="text-[#596777]">Base URL</span>
            <p className="font-mono text-[#F0F4F8] mt-1 truncate">{apiStatus.baseUrl}</p>
          </div>
          <div className="rounded-[10px] bg-[#0D131B] border border-white/[0.07] p-3.5">
            <span className="text-[#596777]">Last Successful Sync</span>
            <p className="font-mono text-[#F0F4F8] mt-1 tabular-nums">
              {formatTimestampShort(lastSuccessfulSync ?? apiStatus.lastUpdated)}
            </p>
          </div>
          <div className="rounded-[10px] bg-[#0D131B] border border-white/[0.07] p-3.5">
            <span className="text-[#596777]">Server Cache TTL</span>
            <p className="font-mono text-[#F0F4F8] mt-1 tabular-nums">
              {apiStatus.cacheTtlSeconds}s (30s auto-poll)
            </p>
          </div>
          <div className="rounded-[10px] bg-[#0D131B] border border-white/[0.07] p-3.5">
            <span className="text-[#596777]">Rate Limit Remaining</span>
            <p className="font-mono text-[#F0F4F8] mt-1 tabular-nums">
              {apiStatus.rateLimitRemaining !== null
                ? apiStatus.rateLimitRemaining.toLocaleString('en-US')
                : 'Not reported'}
            </p>
          </div>
        </div>

        <div className="rounded-[10px] bg-[#0D131B] border border-white/[0.07] p-3.5 text-xs space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[#596777]">Records Analyzed in Current Snapshot</span>
            <span className="font-mono text-[#F0F4F8] tabular-nums">
              {audit.recordsAnalyzed.events} events · {audit.recordsAnalyzed.positions} positions ·{' '}
              {audit.recordsAnalyzed.traders} traders · {audit.recordsAnalyzed.assets} assets
            </span>
          </div>
          <p className="text-[#8996A5] leading-relaxed">{audit.rawFactsVsCalculatedNote}</p>
        </div>

        <div className="border-t border-white/[0.07] pt-4 space-y-2 text-xs">
          <p className="font-medium text-[#F0F4F8] flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[#65E6B2]" />
            Server-Side Credential Architecture
          </p>
          <p className="text-[#8996A5] leading-relaxed">
            API credentials (<span className="font-mono text-[#F0F4F8]">CENTAUR_API_KEY</span> and{' '}
            <span className="font-mono text-[#F0F4F8]">GEMINI_API_KEY</span>) are read exclusively in server-side environment variables using the{' '}
            <span className="font-mono text-[#F0F4F8]">x-api-key</span> header and are never exposed to browser code. Synthetic data is never silently substituted for live telemetry when Centaur is disconnected.
          </p>
        </div>
      </section>

      {/* Centaur Endpoints Integrated */}
      <section className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-6 space-y-4">
        <h2 className="font-display text-[16px] font-medium text-[#F0F4F8]">
          Centaur API v2 Endpoints & Normalization
        </h2>
        <div className="divide-y divide-white/[0.06] text-xs">
          {[
            {
              ep: 'GET /v2/events',
              desc: 'Retrieves timestamped position lifecycle events (open, increase, reduce, close, reversal) with cursor pagination and implied/late flags.',
            },
            {
              ep: 'GET /v2/positions',
              desc: 'Retrieves chronological open and closed positions, entry price, timestamps, and interval returns.',
            },
            {
              ep: 'GET /v2/positions/open',
              desc: 'Retrieves active open positions and directional skew across monitored assets.',
            },
            {
              ep: 'GET /v2/traders/stats & /v2/traders',
              desc: 'Retrieves trader rankings, win rates, average ROI, and Sharpe metrics where disclosed.',
            },
            {
              ep: 'GET /v2/feed & /v2/assets',
              desc: 'Retrieves source feed excerpts and monitored asset classifications when exposed by the API plan.',
            },
          ].map((row) => (
            <div
              key={row.ep}
              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <span className="font-mono text-[#65B8FF] shrink-0">{row.ep}</span>
              <span className="text-[#8996A5] sm:text-right">{row.desc}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Data Integrity & Limitations */}
      <section className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-6 space-y-3">
        <h2 className="font-display text-[16px] font-medium text-[#F0F4F8]">
          Data Integrity & Analytical Limitations
        </h2>
        <ul className="space-y-2 text-xs text-[#8996A5] list-disc pl-4 leading-relaxed">
          {dataLimitations.map((lim, idx) => (
            <li key={idx}>{lim}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
