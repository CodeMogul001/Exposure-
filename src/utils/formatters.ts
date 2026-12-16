import type { ConnectionState, DataProvenance } from '../types/exposure';

export const DATA_UNAVAILABLE = 'Data unavailable';

export function formatUsdCompact(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return DATA_UNAVAILABLE;
  }
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}$${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(0)}`;
}

export function formatPrice(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return DATA_UNAVAILABLE;
  }
  if (value >= 1000) {
    return `$${value.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  }
  if (value >= 1) {
    return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `$${value.toFixed(4)}`;
}

export function formatPct(value: number | null | undefined, signed = true): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return DATA_UNAVAILABLE;
  }
  const prefix = signed && value > 0 ? '+' : '';
  return `${prefix}${value.toFixed(1)}%`;
}

export function formatNumberOrUnavailable(value: number | null | undefined, suffix = ''): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return DATA_UNAVAILABLE;
  }
  return `${value.toLocaleString('en-US')}${suffix}`;
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '—';
  const diffMs = Math.max(0, Date.now() - ts);
  const secs = Math.floor(diffMs / 1000);
  if (secs < 45) return 'Just now';
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return `${days}d ago`;
}

export function formatTimestampShort(iso: string | null | undefined): string {
  if (!iso) return 'Not yet synced';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function provenanceLabel(p: DataProvenance): string {
  switch (p) {
    case 'api_fact':
      return 'Centaur API Fact';
    case 'platform_calculated':
      return 'Platform Calculated';
    case 'ai_explanation':
      return 'AI Grounded Analysis';
    case 'demo_synthetic':
      return 'Demo Synthetic Preview';
  }
}

export function connectionStateMeta(state: ConnectionState): {
  label: ConnectionState;
  colorClass: string;
  borderClass: string;
  bgClass: string;
} {
  switch (state) {
    case 'CONNECTED':
      return {
        label: 'CONNECTED',
        colorClass: 'text-[#65E6B2]',
        borderClass: 'border-[#65E6B2]/25',
        bgClass: 'bg-[#65E6B2]/[0.08]',
      };
    case 'SYNCING':
      return {
        label: 'SYNCING',
        colorClass: 'text-[#65B8FF]',
        borderClass: 'border-[#65B8FF]/25',
        bgClass: 'bg-[#65B8FF]/[0.08]',
      };
    case 'STALE':
      return {
        label: 'STALE',
        colorClass: 'text-[#F4B860]',
        borderClass: 'border-[#F4B860]/25',
        bgClass: 'bg-[#F4B860]/[0.08]',
      };
    case 'DISCONNECTED':
      return {
        label: 'DISCONNECTED',
        colorClass: 'text-[#F16D79]',
        borderClass: 'border-[#F16D79]/25',
        bgClass: 'bg-[#F16D79]/[0.08]',
      };
  }
}
