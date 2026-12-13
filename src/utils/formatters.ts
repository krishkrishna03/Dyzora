import { ColorPaletteId } from '../types/analytics';

export interface PaletteTheme {
  id: ColorPaletteId;
  label: string;
  primary: string;
  secondary: string;
  tertiary: string;
  series: string[];
  glow: string;
}

export const COLOR_PALETTES: Record<ColorPaletteId, PaletteTheme> = {
  cobalt: {
    id: 'cobalt',
    label: 'Cobalt Blue',
    primary: '#3B82F6',
    secondary: '#60A5FA',
    tertiary: '#1D4ED8',
    series: ['#3B82F6', '#F97316', '#10B981', '#F43F5E', '#8B5CF6', '#FBBF24'],
    glow: 'rgba(59, 130, 246, 0.22)',
  },
  cyan: {
    id: 'cyan',
    label: 'Arctic Cyan',
    primary: '#0EA5E9',
    secondary: '#38BDF8',
    tertiary: '#0284C7',
    series: ['#0EA5E9', '#F97316', '#8B5CF6', '#10B981', '#F43F5E', '#FBBF24'],
    glow: 'rgba(14, 165, 233, 0.22)',
  },
  emerald: {
    id: 'emerald',
    label: 'Emerald Teal',
    primary: '#10B981',
    secondary: '#34D399',
    tertiary: '#059669',
    series: ['#10B981', '#F43F5E', '#0EA5E9', '#F59E0B', '#8B5CF6', '#3B82F6'],
    glow: 'rgba(16, 185, 129, 0.22)',
  },
  amber: {
    id: 'amber',
    label: 'Solar Amber',
    primary: '#F59E0B',
    secondary: '#FBBF24',
    tertiary: '#D97706',
    series: ['#F59E0B', '#3B82F6', '#10B981', '#F43F5E', '#8B5CF6', '#0EA5E9'],
    glow: 'rgba(245, 158, 11, 0.22)',
  },
  violet: {
    id: 'violet',
    label: 'Indigo Violet',
    primary: '#8B5CF6',
    secondary: '#A78BFA',
    tertiary: '#6D28D9',
    series: ['#8B5CF6', '#10B981', '#F59E0B', '#0EA5E9', '#F43F5E', '#3B82F6'],
    glow: 'rgba(139, 92, 246, 0.22)',
  },
  rose: {
    id: 'rose',
    label: 'Coral Rose',
    primary: '#F43F5E',
    secondary: '#FB7185',
    tertiary: '#E11D48',
    series: ['#F43F5E', '#0EA5E9', '#10B981', '#F59E0B', '#8B5CF6', '#3B82F6'],
    glow: 'rgba(244, 63, 94, 0.22)',
  },
};

export const PALETTE_ROTATION: ColorPaletteId[] = [
  'cobalt',
  'cyan',
  'emerald',
  'violet',
  'amber',
  'rose',
];

export function formatNumber(
  value: number | null | undefined,
  format: 'number' | 'currency' | 'percent' | 'compact' = 'number',
  decimals?: number
): string {
  if (value === null || value === undefined || Number.isNaN(value) || !Number.isFinite(value)) {
    return '—';
  }

  if (format === 'currency') {
    const abs = Math.abs(value);
    if (abs >= 1_000_000_000) {
      return `$${(value / 1_000_000_000).toFixed(2)}B`;
    }
    if (abs >= 1_000_000) {
      return `$${(value / 1_000_000).toFixed(2)}M`;
    }
    if (abs >= 10_000) {
      return `$${(value / 1_000).toFixed(1)}K`;
    }
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: decimals ?? (abs < 100 ? 2 : 0),
    }).format(value);
  }

  if (format === 'percent') {
    return `${value.toFixed(decimals ?? 1)}%`;
  }

  if (format === 'compact') {
    const abs = Math.abs(value);
    if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`;
    if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
    if (abs >= 10_000) return `${(value / 1_000).toFixed(1)}K`;
    return new Intl.NumberFormat('en-US', {
      maximumFractionDigits: decimals ?? (Number.isInteger(value) ? 0 : 2),
    }).format(value);
  }

  const abs = Math.abs(value);
  const autoDecimals = decimals ?? (Number.isInteger(value) ? 0 : abs < 10 ? 2 : 1);
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: autoDecimals,
  }).format(value);
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, idx);
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function formatDateShort(isoOrStr: string): string {
  const date = new Date(isoOrStr);
  if (Number.isNaN(date.getTime())) return isoOrStr;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function truncateLabel(label: string, maxLen = 22): string {
  if (!label) return '';
  return label.length > maxLen ? `${label.slice(0, maxLen - 1)}…` : label;
}
