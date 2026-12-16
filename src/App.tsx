import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, FlaskConical, RefreshCw } from 'lucide-react';
import type { ConnectionState, ExposureSnapshot, Timeframe } from './types/exposure';
import { Sidebar, type NavSection } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import {
  DetailInspectorDrawer,
  type InspectorTarget,
} from './components/DetailInspectorDrawer';
import { OverviewView } from './views/OverviewView';
import { ExposureGraphView } from './views/ExposureGraphView';
import { CrowdingDetectorView } from './views/CrowdingDetectorView';
import { ExposureShiftsView } from './views/ExposureShiftsView';
import { RiskIntelligenceView } from './views/RiskIntelligenceView';
import { TradersView } from './views/TradersView';
import { SettingsView } from './views/SettingsView';
import { formatTimestampShort } from './utils/formatters';

const AUTO_REFRESH_MS = 30_000;
const IDLE_THRESHOLD_MS = 5 * 60 * 1000;

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [timeframe, setTimeframe] = useState<Timeframe>('24H');
  const [demoPreview, setDemoPreview] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const [snapshot, setSnapshot] = useState<ExposureSnapshot | null>(null);
  const [syncing, setSyncing] = useState(true);
  const [lastSuccessfulSync, setLastSuccessfulSync] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inspector, setInspector] = useState<InspectorTarget>(null);
  const [selectedTraderProfileId, setSelectedTraderProfileId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const inFlightRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const lastFetchAtRef = useRef<number>(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const loadSnapshot = useCallback(
    async (
      tf: Timeframe,
      options: { forceRefresh?: boolean; demo?: boolean; background?: boolean } = {},
    ) => {
      const { forceRefresh = false, demo = demoPreview, background = false } = options;

      // Prevent duplicate concurrent background polls
      if (background && inFlightRef.current) {
        return;
      }

      // Cancel any superseded interactive fetch
      if (!background && abortRef.current) {
        abortRef.current.abort();
      }

      const controller = new AbortController();
      abortRef.current = controller;
      inFlightRef.current = true;
      setSyncing(true);
      if (!background) {
        setError(null);
      }

      try {
        const url = forceRefresh
          ? '/api/exposure/refresh'
          : `/api/exposure/overview?timeframe=${encodeURIComponent(tf)}&demo=${demo ? '1' : '0'}`;
        const res = await fetch(
          url,
          forceRefresh
            ? {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ timeframe: tf, demo }),
                signal: controller.signal,
              }
            : { signal: controller.signal },
        );
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to load exposure telemetry');
        }
        const nextSnapshot = data as ExposureSnapshot;
        lastFetchAtRef.current = Date.now();
        setSnapshot(nextSnapshot);
        setError(null);

        if (
          nextSnapshot.apiStatus.connectionState === 'CONNECTED' &&
          nextSnapshot.apiStatus.lastUpdated
        ) {
          setLastSuccessfulSync(nextSnapshot.apiStatus.lastUpdated);
        } else if (
          nextSnapshot.apiStatus.lastUpdated &&
          nextSnapshot.apiStatus.mode !== 'demo_preview'
        ) {
          setLastSuccessfulSync((prev) => prev ?? nextSnapshot.apiStatus.lastUpdated);
        }

        if (forceRefresh) {
          showToast(
            nextSnapshot.apiStatus.connectionState === 'CONNECTED'
              ? `Live Centaur telemetry synchronized (${tf})`
              : `Sync completed: ${nextSnapshot.apiStatus.connectionState} (${tf})`,
          );
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to reach EXPOSURE backend');
      } finally {
        if (abortRef.current === controller) {
          inFlightRef.current = false;
          setSyncing(false);
        }
      }
    },
    [demoPreview, showToast],
  );

  // Initial & timeframe/demo changes
  useEffect(() => {
    loadSnapshot(timeframe, { forceRefresh: false, demo: demoPreview });
  }, [timeframe, demoPreview, loadSnapshot]);

  // Track user activity so background polling pauses when user is inactive or tab is hidden
  useEffect(() => {
    const bumpActivity = () => {
      lastActivityRef.current = Date.now();
    };
    const events: Array<keyof WindowEventMap> = [
      'mousemove',
      'keydown',
      'mousedown',
      'scroll',
      'touchstart',
    ];
    events.forEach((ev) => window.addEventListener(ev, bumpActivity, { passive: true }));

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        lastActivityRef.current = Date.now();
        if (!demoPreview && Date.now() - lastFetchAtRef.current >= AUTO_REFRESH_MS) {
          loadSnapshot(timeframe, { forceRefresh: false, demo: false, background: true });
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, bumpActivity));
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [timeframe, demoPreview, loadSnapshot]);

  // 30-second automatic refresh interval (active tab + active user + non-demo)
  useEffect(() => {
    if (demoPreview) return;
    const id = window.setInterval(() => {
      const visible = document.visibilityState === 'visible';
      const activeRecently = Date.now() - lastActivityRef.current < IDLE_THRESHOLD_MS;
      if (!visible || !activeRecently) return;
      loadSnapshot(timeframe, { forceRefresh: false, demo: false, background: true });
    }, AUTO_REFRESH_MS);

    return () => window.clearInterval(id);
  }, [timeframe, demoPreview, loadSnapshot]);

  // Global Cmd/Ctrl+K shortcut
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const handleNavigate = (section: NavSection) => {
    setActiveSection(section);
    if (section !== 'traders') {
      setSelectedTraderProfileId(null);
    }
  };

  const handleToggleDemoPreview = (enabled: boolean) => {
    setDemoPreview(enabled);
    if (enabled) {
      showToast('Demo preview enabled (synthetic dataset)');
    } else {
      showToast('Returned to live Centaur connection');
    }
  };

  const handleSelectAssetBySymbol = (symbol: string) => {
    if (!snapshot) return;
    const found = snapshot.assets.find(
      (a) => a.symbol.toUpperCase() === symbol.toUpperCase(),
    );
    if (found) setInspector({ type: 'asset', id: found.id });
  };

  const handleSelectTraderByHandle = (handle: string) => {
    if (!snapshot) return;
    const found = snapshot.traders.find(
      (t) => t.handle.toLowerCase() === handle.toLowerCase(),
    );
    if (found) setInspector({ type: 'trader', id: found.id });
  };

  const effectiveConnectionState: ConnectionState = syncing
    ? 'SYNCING'
    : snapshot?.apiStatus.connectionState ?? 'DISCONNECTED';

  return (
    <div className="min-h-screen bg-[#090D12] text-[#F0F4F8] flex font-sans">
      <Sidebar
        activeSection={activeSection}
        onNavigate={handleNavigate}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        apiStatus={snapshot?.apiStatus}
        connectionState={effectiveConnectionState}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activeSection={activeSection}
          apiStatus={snapshot?.apiStatus}
          connectionState={effectiveConnectionState}
          lastSuccessfulSync={lastSuccessfulSync}
          loading={syncing}
          onRefresh={() =>
            loadSnapshot(timeframe, { forceRefresh: true, demo: demoPreview })
          }
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenSearch={() => setSearchOpen(true)}
          crowdingAlerts={snapshot?.crowding ?? []}
          recentEvents={snapshot?.events ?? []}
          onInspectAsset={(assetId) => setInspector({ type: 'asset', id: assetId })}
          onNavigate={handleNavigate}
        />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 lg:py-8 max-w-[1440px] w-full mx-auto space-y-6">
          {/* Honest Status Banner for Stale, Disconnected, or Explicit Demo Preview */}
          {snapshot && snapshot.apiStatus.mode === 'stale_centaur' && (
            <div className="rounded-[12px] bg-[#111923] border border-[#F4B860]/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-start sm:items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 text-[#F4B860] shrink-0 mt-0.5 sm:mt-0" />
                <div>
                  <span className="font-medium text-[#F4B860]">STALE DATA: </span>
                  <span className="text-[#8996A5]">
                    {snapshot.apiStatus.notice} Retaining last successful sync from{' '}
                    <span className="font-mono text-[#F0F4F8]">
                      {formatTimestampShort(lastSuccessfulSync)}
                    </span>
                    .
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => loadSnapshot(timeframe, { forceRefresh: true, demo: false })}
                disabled={syncing}
                className="px-3 py-1.5 rounded-[8px] bg-[#17222E] border border-white/[0.08] text-[#F0F4F8] hover:border-[#65E6B2]/40 font-medium whitespace-nowrap self-start sm:self-auto"
              >
                Retry Live Sync
              </button>
            </div>
          )}

          {snapshot && snapshot.apiStatus.mode === 'disconnected' && (
            <div className="rounded-[12px] bg-[#111923] border border-[#F16D79]/30 px-4 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 text-[#F16D79] shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-medium text-[#F0F4F8]">
                    Centaur Live Feed Disconnected — Showing Honest Unavailable State
                  </div>
                  <p className="text-[#8996A5]">{snapshot.apiStatus.notice}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => loadSnapshot(timeframe, { forceRefresh: true, demo: false })}
                  disabled={syncing}
                  className="px-3 py-1.5 rounded-[8px] bg-[#17222E] border border-white/[0.08] text-[#F0F4F8] hover:border-[#65E6B2]/40 font-medium whitespace-nowrap"
                >
                  Retry Live Sync
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleDemoPreview(true)}
                  className="px-3 py-1.5 rounded-[8px] bg-[#F4B860]/10 border border-[#F4B860]/30 text-[#F4B860] hover:bg-[#F4B860]/15 font-medium whitespace-nowrap"
                >
                  Preview Demo Dataset
                </button>
              </div>
            </div>
          )}

          {snapshot && snapshot.apiStatus.mode === 'demo_preview' && (
            <div className="rounded-[12px] bg-[#111923] border border-[#F4B860]/30 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-4 w-4 text-[#F4B860] shrink-0" />
                <span className="text-[#8996A5]">
                  <span className="font-medium text-[#F4B860]">DEMO PREVIEW: </span>
                  Viewing synthetic demonstration dataset (explicitly enabled, not live Centaur telemetry).
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleToggleDemoPreview(false)}
                className="px-3 py-1.5 rounded-[8px] bg-[#17222E] border border-white/[0.08] text-[#F0F4F8] hover:border-[#65E6B2]/40 font-medium whitespace-nowrap self-start sm:self-auto"
              >
                Return to Live Connection
              </button>
            </div>
          )}

          {error && !snapshot && (
            <div className="rounded-[16px] bg-[#111923] border border-[#F16D79]/35 p-8 text-center space-y-4">
              <AlertCircle className="h-8 w-8 text-[#F16D79] mx-auto" />
              <div className="space-y-1">
                <h2 className="font-display text-base font-medium text-[#F0F4F8]">
                  Unable to Load Exposure Snapshot
                </h2>
                <p className="text-xs text-[#8996A5]">{error}</p>
              </div>
              <button
                type="button"
                onClick={() => loadSnapshot(timeframe, { forceRefresh: true, demo: demoPreview })}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#17222E] border border-white/[0.1] text-xs font-medium text-[#F0F4F8]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Retry Connection</span>
              </button>
            </div>
          )}

          {syncing && !snapshot && (
            <div className="space-y-6" aria-busy="true" aria-label="Loading intelligence dashboard">
              <div className="h-14 w-80 rounded-[12px] bg-[#111923] animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div
                    key={i}
                    className="h-36 rounded-[14px] bg-[#111923] border border-white/[0.05] animate-pulse"
                  />
                ))}
              </div>
              <div className="h-[420px] rounded-[16px] bg-[#111923] border border-white/[0.05] animate-pulse" />
            </div>
          )}

          {snapshot && (
            <>
              {activeSection === 'overview' && (
                <OverviewView
                  snapshot={snapshot}
                  timeframe={timeframe}
                  onTimeframeChange={setTimeframe}
                  onSelectAsset={(id) => setInspector({ type: 'asset', id })}
                  onSelectTrader={(id) => setInspector({ type: 'trader', id })}
                  onSelectSector={(id) => setInspector({ type: 'sector', id })}
                  onSelectEvent={(id) => setInspector({ type: 'event', id })}
                  onNavigate={handleNavigate}
                />
              )}

              {activeSection === 'graph' && (
                <ExposureGraphView
                  snapshot={snapshot}
                  onOpenFullTraderProfile={(traderId) => {
                    setSelectedTraderProfileId(traderId);
                    setActiveSection('traders');
                  }}
                />
              )}

              {activeSection === 'crowding' && (
                <CrowdingDetectorView
                  snapshot={snapshot}
                  timeframe={timeframe}
                  onSelectAsset={(id) => setInspector({ type: 'asset', id })}
                  onSelectTrader={(id) => setInspector({ type: 'trader', id })}
                />
              )}

              {activeSection === 'shifts' && (
                <ExposureShiftsView
                  snapshot={snapshot}
                  timeframe={timeframe}
                  onTimeframeChange={setTimeframe}
                  onSelectEvent={(id) => setInspector({ type: 'event', id })}
                  onSelectAsset={(id) => setInspector({ type: 'asset', id })}
                  onSelectTrader={(id) => setInspector({ type: 'trader', id })}
                />
              )}

              {activeSection === 'risk' && (
                <RiskIntelligenceView
                  snapshot={snapshot}
                  timeframe={timeframe}
                  demoPreview={demoPreview}
                  onNavigate={handleNavigate}
                  onSelectAssetBySymbol={handleSelectAssetBySymbol}
                  onSelectTraderByHandle={handleSelectTraderByHandle}
                />
              )}

              {activeSection === 'traders' && (
                <TradersView
                  snapshot={snapshot}
                  selectedTraderId={selectedTraderProfileId}
                  onSelectTraderProfile={setSelectedTraderProfileId}
                  onSelectAsset={(id) => setInspector({ type: 'asset', id })}
                />
              )}

              {activeSection === 'settings' && (
                <SettingsView
                  snapshot={snapshot}
                  connectionState={effectiveConnectionState}
                  lastSuccessfulSync={lastSuccessfulSync}
                  demoPreview={demoPreview}
                  onToggleDemoPreview={handleToggleDemoPreview}
                  onRefresh={() =>
                    loadSnapshot(timeframe, { forceRefresh: true, demo: demoPreview })
                  }
                  loading={syncing}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Global Search Palette */}
      <GlobalSearchModal
        open={searchOpen}
        timeframe={timeframe}
        demoPreview={demoPreview}
        onClose={() => setSearchOpen(false)}
        onSelectAsset={(id) => setInspector({ type: 'asset', id })}
        onSelectTrader={(id) => setInspector({ type: 'trader', id })}
        onSelectSector={(id) => setInspector({ type: 'sector', id })}
        onSelectEvent={(id) => setInspector({ type: 'event', id })}
      />

      {/* Slide-Over Detail Inspector */}
      {snapshot && (
        <DetailInspectorDrawer
          target={inspector}
          snapshot={snapshot}
          onClose={() => setInspector(null)}
          onSelectAsset={(id) => setInspector({ type: 'asset', id })}
          onSelectTrader={(id) => setInspector({ type: 'trader', id })}
          onOpenFullTraderProfile={(traderId) => {
            setSelectedTraderProfileId(traderId);
            setActiveSection('traders');
          }}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-[#17222E] border border-[#65E6B2]/35 text-xs font-medium text-[#F0F4F8] shadow-xl"
        >
          <CheckCircle2 className="h-4 w-4 text-[#65E6B2]" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
