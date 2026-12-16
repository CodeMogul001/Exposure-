import { FlaskConical, RefreshCw, ShieldCheck } from 'lucide-react';
import type { ExposureSnapshot } from '../types/exposure';
import { formatTimestampShort } from '../utils/formatters';

interface SettingsViewProps {
  snapshot: ExposureSnapshot;
  onRefresh: () => void;
  loading: boolean;
}

export function SettingsView({ snapshot, onRefresh, loading }: SettingsViewProps) {
  const { apiStatus, audit, dataLimitations } = snapshot;

  return (
    <div className="space-y-7 max-w-4xl">
      <div className="space-y-1">
        <h1 className="font-display text-2xl lg:text-[26px] font-medium tracking-tight text-[#F0F4F8]">
          Settings & Data Provenance
        </h1>
        <p className="text-[13.5px] text-[#8996A5]">
          Inspect demonstration dataset diagnostics, analytical methodology, and server-side AI configuration.
        </p>
      </div>

      {/* Dataset Status */}
      <section className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <FlaskConical className="h-5 w-5 text-[#F4B860]" />
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="font-display text-[16px] font-medium text-[#F0F4F8]">
                  Demonstration Dataset Active
                </h2>
                <span className="px-2 py-0.5 rounded-[6px] border border-[#F4B860]/25 bg-[#F4B860]/[0.08] font-mono text-[10.5px] font-medium text-[#F4B860]">
                  DEMO MODE
                </span>
              </div>
              <p className="text-xs text-[#8996A5] mt-0.5">{apiStatus.provider}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#17222E] border border-white/[0.08] text-xs font-medium text-[#F0F4F8] hover:border-[#65E6B2]/45 disabled:opacity-50 self-start sm:self-auto"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-[#65B8FF]' : ''}`} />
            <span>{loading ? 'Refreshing...' : 'Refresh Snapshot'}</span>
          </button>
        </div>

        <p className="text-xs text-[#8996A5] leading-relaxed rounded-[10px] bg-[#0D131B] border border-white/[0.07] p-3.5">
          {apiStatus.notice}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-[10px] bg-[#0D131B] border border-white/[0.07] p-3.5">
            <span className="text-[#596777]">Dataset Mode</span>
            <p className="font-mono text-[#F0F4F8] mt-1">Deterministic Demo</p>
          </div>
          <div className="rounded-[10px] bg-[#0D131B] border border-white/[0.07] p-3.5">
            <span className="text-[#596777]">Last Generated</span>
            <p className="font-mono text-[#F0F4F8] mt-1 tabular-nums">
              {formatTimestampShort(apiStatus.lastUpdated)}
            </p>
          </div>
          <div className="rounded-[10px] bg-[#0D131B] border border-white/[0.07] p-3.5">
            <span className="text-[#596777]">Timeframe Window</span>
            <p className="font-mono text-[#F0F4F8] mt-1">{snapshot.timeframe}</p>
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
            Server-Side AI Architecture
          </p>
          <p className="text-[#8996A5] leading-relaxed">
            Grounded AI risk synthesis uses <span className="font-mono text-[#F0F4F8]">GEMINI_API_KEY</span> exclusively in server-side environment variables and is never exposed to browser code.
          </p>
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
