import { useEffect, useState } from 'react';
import { Activity, Layers, Search, TrendingUp, Users, X } from 'lucide-react';
import type { Asset, ExposureEvent, SectorFactor, Timeframe, Trader } from '../types/exposure';
import { formatRelativeTime } from '../utils/formatters';
import { parseSafeJsonResponse } from '../utils/apiFetch';

interface SearchResults {
  query: string;
  assets: Asset[];
  traders: Trader[];
  sectors: SectorFactor[];
  events: ExposureEvent[];
}

interface GlobalSearchModalProps {
  open: boolean;
  timeframe: Timeframe;
  demoPreview: boolean;
  onClose: () => void;
  onSelectAsset: (assetId: string) => void;
  onSelectTrader: (traderId: string) => void;
  onSelectSector: (sectorId: string) => void;
  onSelectEvent: (eventId: string) => void;
}

export function GlobalSearchModal({
  open,
  timeframe,
  demoPreview,
  onClose,
  onSelectAsset,
  onSelectTrader,
  onSelectSector,
  onSelectEvent,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResults | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (open) onClose();
      } else if (e.key === 'Escape' && open) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(null);
      setError(null);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/exposure/search?q=${encodeURIComponent(trimmed)}&timeframe=${encodeURIComponent(timeframe)}&demo=${demoPreview ? '1' : '0'}`,
        );
        const data = await parseSafeJsonResponse<SearchResults>(res);
        setResults(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to execute search');
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [query, timeframe, open, demoPreview]);

  if (!open) return null;

  const totalMatches = results
    ? results.assets.length +
      results.traders.length +
      results.sectors.length +
      results.events.length
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4">
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Global Exposure Search"
        className="relative z-10 w-full max-w-2xl rounded-[16px] bg-[#111923] border border-white/[0.1] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/[0.07]">
          <Search className="h-4 w-4 text-[#65E6B2] shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search BTC, ETH, LDO, @MacroVortex, AI Compute, REVERSAL..."
            className="w-full bg-transparent text-sm text-[#F0F4F8] placeholder-[#596777] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="h-7 w-7 flex items-center justify-center rounded-md text-[#8996A5] hover:bg-[#17222E] hover:text-[#F0F4F8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4">
          {!query.trim() && (
            <div className="py-6 px-4 text-center space-y-3">
              <p className="text-sm text-[#8996A5]">
                Search across tracked assets, verified traders, market factors, and lifecycle events.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {['BTC', 'Ethereum', '@MacroVortex', 'AI Compute', 'REVERSAL'].map((hint) => (
                  <button
                    key={hint}
                    type="button"
                    onClick={() => setQuery(hint)}
                    className="px-2.5 py-1 rounded-md bg-[#17222E] border border-white/[0.07] text-xs font-mono text-[#F0F4F8] hover:border-[#65E6B2]/40 transition-colors"
                  >
                    {hint}
                  </button>
                ))}
              </div>
            </div>
          )}

          {loading && (
            <div className="space-y-2 p-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-11 rounded-lg bg-[#17222E]/60 animate-pulse" />
              ))}
            </div>
          )}

          {error && (
            <div className="p-4 text-xs text-[#F16D79]">{error}</div>
          )}

          {!loading && results && totalMatches === 0 && (
            <div className="py-8 text-center text-sm text-[#8996A5]">
              No matching assets, traders, sectors, or events for &ldquo;{results.query}&rdquo;.
            </div>
          )}

          {!loading && results && totalMatches > 0 && (
            <div className="space-y-4">
              {results.assets.length > 0 && (
                <div>
                  <div className="px-2 pb-1.5 text-[11px] font-medium text-[#596777] flex items-center gap-1.5">
                    <TrendingUp className="h-3.5 w-3.5" />
                    <span>Assets ({results.assets.length})</span>
                  </div>
                  <div className="space-y-1">
                    {results.assets.map((asset) => (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() => {
                          onSelectAsset(asset.id);
                          onClose();
                        }}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-[10px] hover:bg-[#17222E] text-left transition-colors"
                      >
                        <div>
                          <span className="font-mono text-sm font-semibold text-[#F0F4F8]">
                            {asset.symbol}
                          </span>
                          <span className="ml-2 text-xs text-[#8996A5]">{asset.name}</span>
                        </div>
                        <span className="text-xs text-[#65B8FF]">{asset.sectorName}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.traders.length > 0 && (
                <div>
                  <div className="px-2 pb-1.5 text-[11px] font-medium text-[#596777] flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5" />
                    <span>Traders ({results.traders.length})</span>
                  </div>
                  <div className="space-y-1">
                    {results.traders.map((trader) => (
                      <button
                        key={trader.id}
                        type="button"
                        onClick={() => {
                          onSelectTrader(trader.id);
                          onClose();
                        }}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-[10px] hover:bg-[#17222E] text-left transition-colors"
                      >
                        <div>
                          <span className="font-mono text-sm font-medium text-[#65E6B2]">
                            {trader.handle}
                          </span>
                          <span className="ml-2 text-xs text-[#8996A5]">{trader.focusStyle}</span>
                        </div>
                        <span className="font-mono text-xs text-[#8996A5]">
                          {trader.rank ? `Rank #${trader.rank}` : trader.platform}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.sectors.length > 0 && (
                <div>
                  <div className="px-2 pb-1.5 text-[11px] font-medium text-[#596777] flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5" />
                    <span>Market Sectors & Factors ({results.sectors.length})</span>
                  </div>
                  <div className="space-y-1">
                    {results.sectors.map((sec) => (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => {
                          onSelectSector(sec.id);
                          onClose();
                        }}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-[10px] hover:bg-[#17222E] text-left transition-colors"
                      >
                        <div className="min-w-0 pr-3">
                          <div className="text-sm font-medium text-[#F0F4F8] truncate">
                            {sec.name}
                          </div>
                          <div className="text-xs text-[#8996A5] truncate">{sec.macroDriver}</div>
                        </div>
                        <span className="text-xs text-[#65B8FF] shrink-0">{sec.sector}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.events.length > 0 && (
                <div>
                  <div className="px-2 pb-1.5 text-[11px] font-medium text-[#596777] flex items-center gap-1.5">
                    <Activity className="h-3.5 w-3.5" />
                    <span>Exposure Events ({results.events.length})</span>
                  </div>
                  <div className="space-y-1">
                    {results.events.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => {
                          onSelectEvent(ev.id);
                          onClose();
                        }}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-[10px] hover:bg-[#17222E] text-left transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#F0F4F8] truncate">
                            <span className="font-mono text-[#65B8FF] mr-1.5">{ev.actionType}</span>
                            {ev.traderHandle} · {ev.assetSymbol} ({ev.direction})
                          </div>
                          <div className="text-xs text-[#8996A5] truncate">{ev.summary}</div>
                        </div>
                        <span className="font-mono text-[11px] text-[#596777] shrink-0">
                          {formatRelativeTime(ev.timestamp)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
