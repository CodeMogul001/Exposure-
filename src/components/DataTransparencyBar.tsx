import { useState } from 'react';
import { ChevronDown, ChevronUp, Database, Info } from 'lucide-react';
import type { ExposureSnapshot } from '../types/exposure';
import { formatTimestampShort } from '../utils/formatters';

interface DataTransparencyBarProps {
  snapshot: ExposureSnapshot;
  sectionTitle: string;
  methodology: string;
}

export function DataTransparencyBar({
  snapshot,
  sectionTitle,
  methodology,
}: DataTransparencyBarProps) {
  const [expanded, setExpanded] = useState(false);
  const { audit, apiStatus } = snapshot;

  return (
    <div className="rounded-[12px] bg-[#0D131B] border border-white/[0.06]">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-[#111923]/60 transition-colors rounded-[12px]"
      >
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <Database className="h-3.5 w-3.5 text-[#65B8FF] shrink-0" />
          <span className="font-medium text-[#F0F4F8]">Data Provenance & Methodology</span>
          <span className="text-[#596777]">·</span>
          <span className="text-[#8996A5]">{audit.source}</span>
          <span className="text-[#596777]">·</span>
          <span className="font-mono text-[#8996A5]">
            {audit.recordsAnalyzed.events} events / {audit.recordsAnalyzed.positions} positions /{' '}
            {audit.recordsAnalyzed.traders} traders
          </span>
        </div>

        <span className="flex items-center gap-1.5 font-mono text-[11px] text-[#65B8FF]">
          <span>{expanded ? 'Hide audit' : 'Inspect data'}</span>
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </span>
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-2 border-t border-white/[0.06] grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-2">
            <div>
              <span className="text-[#596777]">Scope: </span>
              <span className="text-[#F0F4F8] font-medium">{sectionTitle}</span>
            </div>
            <div>
              <span className="text-[#596777]">Last Successful Sync: </span>
              <span className="font-mono text-[#F0F4F8]">
                {formatTimestampShort(audit.lastSuccessfulSync)}
              </span>
            </div>
            <div>
              <span className="text-[#596777]">Calculation Methodology: </span>
              <span className="text-[#8996A5] leading-relaxed">{methodology}</span>
            </div>
          </div>

          <div className="space-y-2">
            <div>
              <span className="text-[#596777]">Raw Facts vs Calculated Analytics: </span>
              <span className="text-[#8996A5] leading-relaxed">{audit.rawFactsVsCalculatedNote}</span>
            </div>
            <div>
              <span className="text-[#596777]">Endpoints Queried: </span>
              <span className="font-mono text-[#65B8FF]">
                {audit.endpointsQueried.length > 0
                  ? audit.endpointsQueried.join(' · ')
                  : 'None (disconnected)'}
              </span>
            </div>
            <div className="flex items-start gap-1.5 text-[#8996A5]">
              <Info className="h-3.5 w-3.5 text-[#F4B860] shrink-0 mt-0.5" />
              <span>{apiStatus.notice}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
