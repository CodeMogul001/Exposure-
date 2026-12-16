import { useState, useRef, useEffect } from 'react';
import {
  AlertTriangle,
  Bell,
  Clock,
  FlaskConical,
  Menu,
  RefreshCw,
  Search,
} from 'lucide-react';
import type {
  ApiConnectionStatus,
  ConnectionState,
  CrowdingMetric,
  ExposureEvent,
} from '../types/exposure';
import {
  connectionStateMeta,
  formatRelativeTime,
  formatTimestampShort,
} from '../utils/formatters';
import type { NavSection } from './Sidebar';

interface TopBarProps {
  activeSection: NavSection;
  apiStatus?: ApiConnectionStatus;
  connectionState: ConnectionState;
  lastSuccessfulSync: string | null;
  loading: boolean;
  onRefresh: () => void;
  onOpenMobileMenu: () => void;
  onOpenSearch: () => void;
  crowdingAlerts: CrowdingMetric[];
  recentEvents: ExposureEvent[];
  onInspectAsset: (assetId: string) => void;
  onNavigate: (section: NavSection) => void;
}

const SECTION_LABELS: Record<NavSection, string> = {
  overview: 'Overview',
  graph: 'Exposure Graph',
  crowding: 'Crowding Detector',
  shifts: 'Exposure Shifts',
  risk: 'Risk Intelligence',
  traders: 'Trader Intelligence',
  settings: 'Settings & Data Provenance',
};

export function TopBar({
  activeSection,
  apiStatus,
  connectionState,
  lastSuccessfulSync,
  loading,
  onRefresh,
  onOpenMobileMenu,
  onOpenSearch,
  crowdingAlerts,
  recentEvents,
  onInspectAsset,
  onNavigate,
}: TopBarProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    }
    if (notifOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [notifOpen]);

  const activeAlerts = crowdingAlerts.filter((c) => c.alertMessage !== null);
  const stateMeta = connectionStateMeta(connectionState);
  const isDemoPreview = apiStatus?.mode === 'demo_preview';

  return (
    <header className="sticky top-0 z-30 h-16 bg-[#090D12]/90 backdrop-blur-md border-b border-white/[0.07] px-4 lg:px-8 flex items-center justify-between gap-4">
      {/* Left: Mobile menu button + Section breadcrumb + Global Search trigger */}
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#111923] border border-white/[0.07] text-[#F0F4F8] shrink-0"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="hidden xl:flex items-center gap-2 text-[13px] shrink-0">
          <span className="text-[#596777]">EXPOSURE</span>
          <span className="text-[#596777]">/</span>
          <span className="font-medium text-[#F0F4F8] whitespace-nowrap">
            {SECTION_LABELS[activeSection]}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenSearch}
          className="flex items-center justify-between gap-3 w-full max-w-md h-9 px-3 rounded-[10px] bg-[#111923] border border-white/[0.07] hover:border-white/[0.15] text-left transition-colors"
        >
          <span className="flex items-center gap-2 text-[13px] text-[#8996A5] truncate">
            <Search className="h-3.5 w-3.5 text-[#596777] shrink-0" />
            <span className="truncate">Search assets, traders, sectors, or events...</span>
          </span>
          <kbd className="hidden sm:inline-block font-mono text-[11px] text-[#596777] px-1.5 py-0.5 rounded bg-[#0D131B] border border-white/[0.06] shrink-0">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Right: Connection State, Sync Time, Notifications, Manual Refresh, Avatar */}
      <div className="flex items-center gap-2.5 lg:gap-3.5 shrink-0">
        {isDemoPreview ? (
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] bg-[#F4B860]/10 border border-[#F4B860]/25 text-[#F4B860] font-mono text-[11px] font-medium whitespace-nowrap"
          >
            <FlaskConical className="h-3.5 w-3.5 shrink-0" />
            <span>DEMO PREVIEW</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            title={apiStatus?.notice}
            className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] border font-mono text-[11px] font-medium whitespace-nowrap transition-colors ${stateMeta.bgClass} ${stateMeta.borderClass} ${stateMeta.colorClass}`}
          >
            <span>{stateMeta.label}</span>
          </button>
        )}

        <div
          className="hidden md:flex items-center gap-1.5 text-xs text-[#8996A5] whitespace-nowrap"
          title="Last successful Centaur synchronization timestamp"
        >
          <Clock className="h-3.5 w-3.5 text-[#596777]" />
          <span className="font-mono text-[11.5px] tabular-nums">
            {formatTimestampShort(lastSuccessfulSync)}
          </span>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          title="Manual refresh"
          aria-label="Refresh Centaur data"
          className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#111923] border border-white/[0.07] text-[#8996A5] hover:text-[#F0F4F8] hover:border-white/[0.15] transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-[#65B8FF]' : ''}`} />
        </button>

        {/* Notifications Popover */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            aria-label="Open risk and crowding notifications"
            className="relative flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#111923] border border-white/[0.07] text-[#8996A5] hover:text-[#F0F4F8] hover:border-white/[0.15] transition-colors"
          >
            <Bell className="h-4 w-4" />
            {activeAlerts.length > 0 && (
              <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-[#F4B860] text-[#090D12] font-mono text-[10px] font-semibold flex items-center justify-center">
                {activeAlerts.length}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-[12px] bg-[#111923] border border-white/[0.1] shadow-2xl overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between">
                <span className="text-xs font-medium text-[#F0F4F8]">
                  Active Risk & Crowding Signals
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    onNavigate('crowding');
                  }}
                  className="text-xs text-[#65B8FF] hover:underline"
                >
                  View all
                </button>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-white/[0.06]">
                {activeAlerts.length === 0 ? (
                  <div className="p-4 text-xs text-[#8996A5]">
                    No elevated crowding thresholds triggered in current retrieved data.
                  </div>
                ) : (
                  activeAlerts.map((alert) => (
                    <button
                      key={alert.assetId}
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onInspectAsset(alert.assetId);
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-[#17222E] transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#F0F4F8] flex items-center gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5 text-[#F4B860]" />
                          {alert.assetSymbol} · {alert.category}
                        </span>
                        <span className="font-mono text-[#F4B860]">{alert.score}/100</span>
                      </div>
                      <p className="text-xs text-[#8996A5] leading-relaxed">
                        {alert.alertMessage}
                      </p>
                    </button>
                  ))
                )}
                {recentEvents.slice(0, 2).map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      onNavigate('shifts');
                    }}
                    className="w-full text-left px-4 py-3 hover:bg-[#17222E] transition-colors space-y-1"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-medium text-[#65B8FF]">
                        {ev.actionType} · {ev.assetSymbol}
                      </span>
                      <span className="font-mono text-[#596777]">
                        {formatRelativeTime(ev.timestamp)}
                      </span>
                    </div>
                    <p className="text-xs text-[#8996A5] truncate">{ev.summary}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* User Avatar */}
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          title="Analyst Profile & System Preferences"
          className="hidden sm:flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#17222E] border border-white/[0.08] font-mono text-xs font-medium text-[#65E6B2] hover:border-[#65E6B2]/40 transition-colors"
        >
          ER
        </button>
      </div>
    </header>
  );
}
