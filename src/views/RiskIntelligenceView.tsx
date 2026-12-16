import { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BrainCircuit,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import type {
  AiRiskExplanation,
  ExposureSnapshot,
  RiskCategory,
  RiskFinding,
  Timeframe,
} from '../types/exposure';
import {
  DATA_UNAVAILABLE,
  formatTimestampShort,
  provenanceLabel,
} from '../utils/formatters';
import { DataTransparencyBar } from '../components/DataTransparencyBar';
import type { NavSection } from '../components/Sidebar';

interface RiskIntelligenceViewProps {
  snapshot: ExposureSnapshot;
  timeframe: Timeframe;
  demoPreview: boolean;
  onNavigate: (section: NavSection) => void;
  onSelectAssetBySymbol: (symbol: string) => void;
  onSelectTraderByHandle: (handle: string) => void;
}

const RISK_CATEGORIES: RiskCategory[] = [
  'Concentration Risk',
  'Directional Crowding',
  'Shared Market Exposure',
  'Trader Dependency',
  'Position Reversal',
  'Sector Exposure',
];

export function RiskIntelligenceView({
  snapshot,
  timeframe,
  demoPreview,
  onNavigate,
  onSelectAssetBySymbol,
  onSelectTraderByHandle,
}: RiskIntelligenceViewProps) {
  const [activeCategory, setActiveCategory] = useState<RiskCategory | 'ALL'>('ALL');
  const [aiExplanations, setAiExplanations] = useState<Record<string, AiRiskExplanation>>({});
  const [loadingCategory, setLoadingCategory] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [focusAsset, setFocusAsset] = useState<string>('');

  const isDisconnected = snapshot.apiStatus.mode === 'disconnected';
  const visibleFindings = snapshot.riskFindings.filter((f) =>
    activeCategory === 'ALL' ? true : f.category === activeCategory,
  );

  const requestAiSynthesis = async (category: RiskCategory, finding?: RiskFinding) => {
    if (isDisconnected) return;
    const key = finding?.id ?? category;
    setLoadingCategory(key);
    setAiError(null);

    try {
      const res = await fetch('/api/risk/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          timeframe,
          category,
          findingId: finding?.id,
          focusAsset: focusAsset || undefined,
          demo: demoPreview,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate grounded AI explanation');
      }
      setAiExplanations((prev) => ({
        ...prev,
        [key]: data as AiRiskExplanation,
      }));
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate risk explanation');
    } finally {
      setLoadingCategory(null);
    }
  };

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1 max-w-3xl">
          <h1 className="font-display text-2xl lg:text-[26px] font-medium tracking-tight text-[#F0F4F8] text-balance">
            Risk Intelligence
          </h1>
          <p className="text-[13.5px] text-[#8996A5]">
            Translate multi-trader positioning telemetry into evidence-backed risk explanations strictly grounded in retrieved records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Focus asset for AI analysis"
            value={focusAsset}
            onChange={(e) => setFocusAsset(e.target.value)}
            disabled={isDisconnected || snapshot.assets.length === 0}
            className="h-9 px-3 rounded-[9px] bg-[#0D131B] border border-white/[0.08] font-mono text-xs text-[#F0F4F8] focus:outline-none focus:border-[#65E6B2] disabled:opacity-50"
          >
            <option value="">All Monitored Assets</option>
            {snapshot.assets.map((a) => (
              <option key={a.id} value={a.symbol}>
                Focus: {a.symbol} ({a.sectorName})
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={loadingCategory !== null || isDisconnected}
            onClick={() =>
              requestAiSynthesis(
                activeCategory === 'ALL' ? 'Shared Market Exposure' : activeCategory,
              )
            }
            className="inline-flex items-center gap-2 h-9 px-4 rounded-[9px] bg-[#17222E] border border-[#65E6B2]/40 text-xs font-medium text-[#65E6B2] hover:bg-[#65E6B2]/10 transition-colors disabled:opacity-45 whitespace-nowrap"
          >
            {loadingCategory === (activeCategory === 'ALL' ? 'Shared Market Exposure' : activeCategory) ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <BrainCircuit className="h-3.5 w-3.5" />
            )}
            <span>
              Synthesize{' '}
              {activeCategory === 'ALL' ? 'Shared Market Exposure' : activeCategory}
            </span>
          </button>
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-[12px] bg-[#0D131B] border border-white/[0.07]">
        <button
          type="button"
          onClick={() => setActiveCategory('ALL')}
          className={`px-3 py-1.5 rounded-[8px] text-xs font-medium transition-colors whitespace-nowrap ${
            activeCategory === 'ALL'
              ? 'bg-[#17222E] text-[#F0F4F8]'
              : 'text-[#8996A5] hover:text-[#F0F4F8]'
          }`}
        >
          All Categories ({snapshot.riskFindings.length})
        </button>
        {RISK_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setActiveCategory(cat)}
            className={`px-3 py-1.5 rounded-[8px] text-xs font-medium transition-colors whitespace-nowrap ${
              activeCategory === cat
                ? 'bg-[#17222E] text-[#65B8FF]'
                : 'text-[#8996A5] hover:text-[#F0F4F8]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <DataTransparencyBar
        snapshot={snapshot}
        sectionTitle="Risk Intelligence Findings & Synthesis"
        methodology="Detects concentration, crowding, shared factor dependencies, and position reversals deterministically from Centaur records; AI synthesis only interprets retrieved metrics without inventing figures."
      />

      {aiError && (
        <div className="rounded-[12px] bg-[#F16D79]/10 border border-[#F16D79]/30 p-4 text-xs text-[#F16D79]">
          {aiError}
        </div>
      )}

      {/* Top-level custom AI synthesis output when triggered from header */}
      {Object.entries(aiExplanations)
        .filter(([k]) => RISK_CATEGORIES.includes(k as RiskCategory))
        .map(([k, exp]) => (
          <AiExplanationCard
            key={k}
            explanation={exp}
            onSelectAssetBySymbol={onSelectAssetBySymbol}
            onSelectTraderByHandle={onSelectTraderByHandle}
          />
        ))}

      {/* Structured Risk Findings Grid or Empty/Unavailable State */}
      {visibleFindings.length === 0 ? (
        <div className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-10 text-center space-y-2">
          <p className="font-mono text-sm text-[#F0F4F8]">{DATA_UNAVAILABLE}</p>
          <p className="text-xs text-[#8996A5] max-w-xl mx-auto">
            {isDisconnected
              ? snapshot.apiStatus.notice
              : 'No risk findings triggered for the selected category and timeframe in retrieved Centaur telemetry.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {visibleFindings.map((finding) => {
            const sevColor =
              finding.severity === 'critical'
                ? 'text-[#F16D79]'
                : finding.severity === 'elevated'
                  ? 'text-[#F4B860]'
                  : 'text-[#65B8FF]';
            const linkedAi = aiExplanations[finding.id];
            const isLoadingThis = loadingCategory === finding.id;

            return (
              <article
                key={finding.id}
                className="rounded-[16px] bg-[#111923] border border-white/[0.07] p-5 lg:p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-4">
                  {/* Kicker & Severity */}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className={`flex items-center gap-1.5 font-medium ${sevColor}`}>
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {finding.category} · {finding.severity.toUpperCase()}
                    </span>
                    <span className="font-mono text-[#8996A5]">
                      {finding.timeframe} · Confidence: {finding.confidenceLevel}
                    </span>
                  </div>

                  <div>
                    <h2 className="font-display text-[17px] font-medium text-[#F0F4F8] leading-snug">
                      {finding.title}
                    </h2>
                    <p className="text-[13px] text-[#8996A5] mt-2 leading-relaxed">
                      {finding.summary}
                    </p>
                  </div>

                  {/* Supporting Data */}
                  <div className="border-t border-white/[0.07] pt-3.5 space-y-2">
                    <p className="text-[11px] font-medium text-[#596777] uppercase tracking-wider">
                      Supporting Telemetry
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {finding.supportingData.map((sd, idx) => (
                        <div
                          key={idx}
                          className="rounded-[9px] bg-[#0D131B] border border-white/[0.06] px-3 py-2 text-xs"
                        >
                          <div className="text-[#8996A5]">{sd.label}</div>
                          <div className="font-mono text-[#F0F4F8] font-medium mt-0.5 tabular-nums">
                            {sd.value}
                          </div>
                          <div className="text-[10.5px] text-[#596777] mt-0.5">
                            {provenanceLabel(sd.provenance)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Relevant Assets & Traders */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-[#596777]">Assets:</span>
                    {finding.relevantAssets.map((sym) => (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => onSelectAssetBySymbol(sym)}
                        className="font-mono text-[#65B8FF] hover:underline"
                      >
                        {sym}
                      </button>
                    ))}
                    <span className="text-[#596777] ml-2">Traders:</span>
                    {finding.relevantTraders.slice(0, 4).map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => onSelectTraderByHandle(h)}
                        className="font-mono text-[#65E6B2] hover:underline"
                      >
                        {h}
                      </button>
                    ))}
                  </div>

                  {/* Important Limitations */}
                  <p className="text-xs text-[#596777] leading-relaxed border-t border-white/[0.06] pt-3">
                    Limitation: {finding.limitations}
                  </p>

                  {/* Inline AI Explanation if requested */}
                  {linkedAi && (
                    <AiExplanationCard
                      explanation={linkedAi}
                      onSelectAssetBySymbol={onSelectAssetBySymbol}
                      onSelectTraderByHandle={onSelectTraderByHandle}
                      compact
                    />
                  )}
                </div>

                {/* Action Footer */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4">
                  <button
                    type="button"
                    onClick={() => onNavigate(finding.evidenceView)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#65B8FF] hover:underline"
                  >
                    <span>Inspect underlying evidence</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    disabled={loadingCategory !== null || isDisconnected}
                    onClick={() => requestAiSynthesis(finding.category, finding)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#17222E] border border-white/[0.08] hover:border-[#65E6B2]/45 text-xs font-medium text-[#F0F4F8] transition-colors disabled:opacity-45"
                  >
                    {isLoadingThis ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#65E6B2]" />
                    ) : (
                      <BrainCircuit className="h-3.5 w-3.5 text-[#65E6B2]" />
                    )}
                    <span>{linkedAi ? 'Regenerate AI Analysis' : 'Explain with AI'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function AiExplanationCard({
  explanation,
  onSelectAssetBySymbol,
  onSelectTraderByHandle,
  compact = false,
}: {
  explanation: AiRiskExplanation;
  onSelectAssetBySymbol: (symbol: string) => void;
  onSelectTraderByHandle: (handle: string) => void;
  compact?: boolean;
}) {
  return (
    <div
      className={`rounded-[12px] bg-[#0D131B] border border-[#65E6B2]/25 ${
        compact ? 'p-4' : 'p-5'
      } space-y-3`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-1.5 font-medium text-[#65E6B2]">
          <ShieldCheck className="h-4 w-4" />
          AI-Grounded Risk Interpretation · {explanation.category}
        </span>
        <span className="font-mono text-[#8996A5]">
          {explanation.timeframe} · Confidence: {explanation.confidenceLevel} ·{' '}
          {formatTimestampShort(explanation.generatedAt)}
        </span>
      </div>

      <p className="text-[13px] text-[#F0F4F8] leading-relaxed">{explanation.finding}</p>

      {explanation.supportingData.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {explanation.supportingData.map((row, idx) => (
            <div
              key={idx}
              className="rounded-[8px] bg-[#111923] border border-white/[0.06] px-3 py-2 text-xs"
            >
              <span className="text-[#8996A5]">{row.metric}: </span>
              <span className="font-mono text-[#F0F4F8] tabular-nums">{row.value}</span>
              <div className="text-[10.5px] text-[#596777]">{row.provenance}</div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-[#596777]">Cited Assets:</span>
        {explanation.relevantAssets.map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => onSelectAssetBySymbol(a)}
            className="font-mono text-[#65B8FF] hover:underline"
          >
            {a}
          </button>
        ))}
        <span className="text-[#596777] ml-2">Cited Traders:</span>
        {explanation.relevantTraders.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => onSelectTraderByHandle(t)}
            className="font-mono text-[#65E6B2] hover:underline"
          >
            {t}
          </button>
        ))}
      </div>

      <p className="text-[11.5px] text-[#8996A5] border-t border-white/[0.06] pt-2">
        Limitations: {explanation.limitations}
      </p>
    </div>
  );
}
