import {
  Activity,
  BrainCircuit,
  ChevronLeft,
  ChevronRight,
  Database,
  FlaskConical,
  Gauge,
  LayoutDashboard,
  Network,
  Radio,
  RefreshCw,
  Settings,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import type { ApiConnectionStatus, ConnectionState } from '../types/exposure';
import { connectionStateMeta } from '../utils/formatters';

export type NavSection =
  | 'overview'
  | 'graph'
  | 'crowding'
  | 'shifts'
  | 'risk'
  | 'traders'
  | 'settings';

interface SidebarProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  apiStatus?: ApiConnectionStatus;
  connectionState: ConnectionState;
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'graph', label: 'Exposure Graph', icon: Network },
  { id: 'crowding', label: 'Crowding Detector', icon: Gauge },
  { id: 'shifts', label: 'Exposure Shifts', icon: Activity },
  { id: 'risk', label: 'Risk Intelligence', icon: BrainCircuit },
  { id: 'traders', label: 'Traders', icon: Users },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function ExposureMark() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="2.5"
        y="2.5"
        width="19"
        height="19"
        rx="4"
        stroke="#65E6B2"
        strokeWidth="1.5"
      />
      <circle cx="8.5" cy="8.5" r="2" fill="#65E6B2" />
      <circle cx="15.5" cy="8.5" r="1.75" fill="#65B8FF" />
      <circle cx="12" cy="15.5" r="2.25" fill="#F0F4F8" />
      <path
        d="M8.5 8.5L15.5 8.5M8.5 8.5L12 15.5M15.5 8.5L12 15.5"
        stroke="rgba(240,244,248,0.45)"
        strokeWidth="1.2"
      />
    </svg>
  );
}

export function Sidebar({
  activeSection,
  onNavigate,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  apiStatus,
  connectionState,
}: SidebarProps) {
  const stateMeta = connectionStateMeta(connectionState);
  const isDemoPreview = apiStatus?.mode === 'demo_preview';

  const StateIcon =
    connectionState === 'SYNCING'
      ? RefreshCw
      : connectionState === 'CONNECTED'
        ? Database
        : isDemoPreview
          ? FlaskConical
          : WifiOff;

  const content = (
    <div className="flex h-full flex-col justify-between bg-[#0D131B] border-r border-white/[0.07]">
      <div>
        {/* Brand Header */}
        <div className="flex h-16 items-center justify-between px-4 border-b border-white/[0.07]">
          <button
            type="button"
            onClick={() => {
              onNavigate('overview');
              onCloseMobile();
            }}
            className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#65E6B2] rounded-lg px-1 py-1"
          >
            <ExposureMark />
            {!collapsed && (
              <span className="font-display text-[14.5px] font-semibold tracking-[0.14em] text-[#F0F4F8] whitespace-nowrap">
                EXPOSURE
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:flex h-7 w-7 items-center justify-center rounded-md text-[#8996A5] hover:bg-[#17222E] hover:text-[#F0F4F8] transition-colors"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="lg:hidden flex h-9 w-9 items-center justify-center rounded-md text-[#8996A5] hover:bg-[#17222E] hover:text-[#F0F4F8]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="px-3 py-4 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  onCloseMobile();
                }}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-[10px] text-[13px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#17222E] text-[#F0F4F8] border border-white/[0.08]'
                    : 'text-[#8996A5] hover:text-[#F0F4F8] hover:bg-[#111923] border border-transparent'
                } ${collapsed ? 'justify-center px-2' : ''}`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-[#65E6B2]' : 'text-[#8996A5]'
                  }`}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Data Provenance, Market Status & User Profile */}
      <div className="border-t border-white/[0.07] p-3 space-y-3">
        {!collapsed ? (
          <div className="rounded-[12px] bg-[#111923] border border-white/[0.07] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className={`flex items-center gap-1.5 font-mono text-[11px] font-medium ${stateMeta.colorClass}`}>
                <StateIcon
                  className={`h-3.5 w-3.5 ${
                    connectionState === 'SYNCING' ? 'animate-spin' : ''
                  }`}
                />
                <span>{isDemoPreview ? 'DEMO PREVIEW' : stateMeta.label}</span>
              </span>
              <span className="font-mono text-[11px] text-[#596777]">Centaur v2</span>
            </div>
            <div className="flex items-center gap-1.5 text-[11.5px] text-[#8996A5]">
              <Radio className="h-3 w-3 text-[#65B8FF] shrink-0" />
              <span className="truncate">{apiStatus?.marketStatus ?? '24/7 Continuous Markets'}</span>
            </div>
          </div>
        ) : (
          <div
            className="flex flex-col items-center gap-2 py-2"
            title={isDemoPreview ? 'Demo Preview' : `Centaur API: ${stateMeta.label}`}
          >
            <StateIcon
              className={`h-4 w-4 ${stateMeta.colorClass} ${
                connectionState === 'SYNCING' ? 'animate-spin' : ''
              }`}
            />
          </div>
        )}

        {/* Analyst Profile */}
        <div
          className={`flex items-center gap-2.5 px-1.5 py-1 rounded-[10px] ${
            collapsed ? 'justify-center' : ''
          }`}
        >
          <div className="h-8 w-8 rounded-lg bg-[#17222E] border border-white/[0.09] flex items-center justify-center font-mono text-xs font-medium text-[#65E6B2] shrink-0">
            ER
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-[#F0F4F8] truncate">Elena Rostova</p>
              <p className="text-[11px] text-[#8996A5] truncate">Risk Intelligence Desk</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[244px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{content}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[264px] max-w-[85vw] h-full">{content}</aside>
        </div>
      )}
    </>
  );
}
