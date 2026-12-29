import { format } from 'date-fns';
import {
  AggregationType,
  ColumnProfile,
  DashboardFilters,
  DataRow,
  TimeGranularity,
  WidgetConfig,
} from '../types/analytics';
import { isNullishValue, parseDateValue, parseNumericValue } from './dataParser';

export function filterDatasetRows(
  sampleRows: DataRow[],
  filters: DashboardFilters
): DataRow[] {
  const catEntries = Object.entries(filters.categorical || {}).filter(
    ([, values]) => values && values.length > 0
  );
  const hasDateFilter = Boolean(filters.dateColumn && (filters.dateStart || filters.dateEnd));

  if (catEntries.length === 0 && !hasDateFilter) {
    return sampleRows;
  }

  const toDayKey = (dt: Date): string => {
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const startDay = filters.dateStart?.trim() || '';
  const endDay = filters.dateEnd?.trim() || '';

  return sampleRows.filter((row) => {
    for (const [col, allowed] of catEntries) {
      const val = row?.[col];
      const str = isNullishValue(val) ? '(Empty)' : String(val).trim();
      if (!allowed.includes(str)) return false;
    }

    if (hasDateFilter && filters.dateColumn) {
      const dt = parseDateValue(row?.[filters.dateColumn]);
      if (!dt) return false;
      const dayKey = toDayKey(dt);
      if (startDay && dayKey < startDay) return false;
      if (endDay && dayKey > endDay) return false;
    }

    return true;
  });
}

function aggregateNumbers(values: number[], agg: AggregationType): number {
  if (values.length === 0) return 0;
  if (agg === 'count') return values.length;
  if (agg === 'min') {
    let m = values[0];
    for (let i = 1; i < values.length; i++) if (values[i] < m) m = values[i];
    return m;
  }
  if (agg === 'max') {
    let m = values[0];
    for (let i = 1; i < values.length; i++) if (values[i] > m) m = values[i];
    return m;
  }
  let sum = 0;
  for (let i = 0; i < values.length; i++) sum += values[i];
  return agg === 'avg' ? sum / values.length : sum;
}

export interface ComputedKpiResult {
  value: number;
  rowCount: number;
  format: 'number' | 'currency' | 'percent' | 'compact';
  sparkline: { label: string; value: number }[];
  trendDeltaPct: number | null;
}

export function computeWidgetKpi(
  widget: WidgetConfig,
  filteredRows: DataRow[],
  totalDatasetRows: number,
  totalSampleRows: number,
  columns: ColumnProfile[],
  isFiltered: boolean
): ComputedKpiResult {
  const agg = widget.aggregation ?? 'sum';
  const yCol = widget.yAxis;
  const colProfile = columns.find((c) => c.name === yCol);
  const dateCol = columns.find((c) => c.role === 'date')?.name;
  const kpiFormat: ComputedKpiResult['format'] =
    widget.kpiFormat ??
    (colProfile?.isCurrency
      ? 'currency'
      : colProfile?.isPercentage
        ? 'percent'
        : 'compact');

  let value = 0;
  let rowCount = filteredRows.length;

  if (!yCol || agg === 'count') {
    value = filteredRows.length;
  } else {
    const nums: number[] = [];
    for (let i = 0; i < filteredRows.length; i++) {
      const n = parseNumericValue(filteredRows[i]?.[yCol]);
      if (n !== null) nums.push(n);
    }
    rowCount = nums.length;
    value = aggregateNumbers(nums, agg);
  }

  // Compute compact sparkline if a date column exists
  const sparkline: { label: string; value: number }[] = [];
  let trendDeltaPct: number | null = null;

  if (dateCol && filteredRows.length >= 6) {
    const buckets = new Map<string, { sortKey: number; vals: number[]; count: number }>();
    for (let i = 0; i < filteredRows.length; i++) {
      const dt = parseDateValue(filteredRows[i]?.[dateCol]);
      if (!dt) continue;
      const key = format(dt, 'yyyy-MM');
      const sortKey = new Date(dt.getFullYear(), dt.getMonth(), 1).getTime();
      let b = buckets.get(key);
      if (!b) {
        b = { sortKey, vals: [], count: 0 };
        buckets.set(key, b);
      }
      b.count++;
      if (yCol) {
        const n = parseNumericValue(filteredRows[i]?.[yCol]);
        if (n !== null) b.vals.push(n);
      }
    }

    const sorted = Array.from(buckets.entries()).sort((a, b) => a[1].sortKey - b[1].sortKey);
    const sliced = sorted.slice(-14);
    for (const [label, b] of sliced) {
      const ptVal =
        !yCol || agg === 'count' ? b.count : aggregateNumbers(b.vals, agg);
      sparkline.push({ label, value: Number(ptVal.toFixed(2)) });
    }

    if (sparkline.length >= 2) {
      const prev = sparkline[sparkline.length - 2].value;
      const curr = sparkline[sparkline.length - 1].value;
      if (prev > 0) {
        trendDeltaPct = Number((((curr - prev) / prev) * 100).toFixed(1));
      }
    }
  }

  return {
    value,
    rowCount,
    format: kpiFormat,
    sparkline,
    trendDeltaPct,
  };
}

export interface ChartDatum {
  name: string;
  rawName: string;
  value: number;
  secondary?: number;
  count: number;
  sortKey?: number;
}

export function computeCategoricalChartData(
  widget: WidgetConfig,
  filteredRows: DataRow[]
): ChartDatum[] {
  const xCol = widget.xAxis;
  const yCol = widget.yAxis;
  const secCol = widget.secondaryMetric;
  const agg = widget.aggregation ?? (yCol ? 'sum' : 'count');
  const limit = widget.limit ?? 10;

  if (!xCol) return [];

  const groups = new Map<string, { primary: number[]; secondary: number[]; count: number }>();

  for (let i = 0; i < filteredRows.length; i++) {
    const row = filteredRows[i];
    const rawX = row?.[xCol];
    if (isNullishValue(rawX)) continue;
    const key = String(rawX).trim();

    let g = groups.get(key);
    if (!g) {
      g = { primary: [], secondary: [], count: 0 };
      groups.set(key, g);
    }
    g.count++;

    if (yCol) {
      const n = parseNumericValue(row?.[yCol]);
      if (n !== null) g.primary.push(n);
    }
    if (secCol) {
      const s = parseNumericValue(row?.[secCol]);
      if (s !== null) g.secondary.push(s);
    }
  }

  const result: ChartDatum[] = [];
  for (const [name, g] of groups.entries()) {
    const primaryVal = yCol && agg !== 'count' ? aggregateNumbers(g.primary, agg) : g.count;
    const secondaryVal = secCol
      ? aggregateNumbers(g.secondary, agg === 'count' ? 'sum' : agg)
      : undefined;

    result.push({
      name,
      rawName: name,
      value: Number(primaryVal.toFixed(2)),
      secondary: secondaryVal !== undefined ? Number(secondaryVal.toFixed(2)) : undefined,
      count: g.count,
    });
  }

  result.sort((a, b) => b.value - a.value);
  return result.slice(0, limit);
}

export function computeTimeSeriesChartData(
  widget: WidgetConfig,
  filteredRows: DataRow[],
  columns: ColumnProfile[],
  granularityOverride: 'auto' | 'day' | 'month' | 'year' = 'auto'
): ChartDatum[] {
  const xCol = widget.xAxis;
  if (!xCol) return [];

  const colProfile = columns.find((c) => c.name === xCol);
  if (colProfile && colProfile.type !== 'date') {
    const data = computeCategoricalChartData({ ...widget, limit: 24 }, filteredRows);
    return data.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  }

  const yCol = widget.yAxis;
  const secCol = widget.secondaryMetric;
  const agg = widget.aggregation ?? (yCol ? 'sum' : 'count');

  const entries: { date: Date; row: DataRow }[] = [];
  let minTs = Infinity;
  let maxTs = -Infinity;

  for (let i = 0; i < filteredRows.length; i++) {
    const dt = parseDateValue(filteredRows[i]?.[xCol]);
    if (!dt) continue;
    const ts = dt.getTime();
    if (ts < minTs) minTs = ts;
    if (ts > maxTs) maxTs = ts;
    entries.push({ date: dt, row: filteredRows[i] });
  }

  if (entries.length === 0) return [];
  const spanDays = Math.max(1, Math.round((maxTs - minTs) / 86400000));
  const granularity: TimeGranularity =
    granularityOverride !== 'auto'
      ? granularityOverride
      : spanDays <= 90
        ? 'day'
        : spanDays <= 1095
          ? 'month'
          : 'year';

  const buckets = new Map<
    string,
    { label: string; sortKey: number; primary: number[]; secondary: number[]; count: number }
  >();

  for (const { date, row } of entries) {
    let key: string;
    let label: string;
    let sortKey: number;
    if (granularity === 'day') {
      key = format(date, 'yyyy-MM-dd');
      label = format(date, 'MMM d');
      sortKey = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    } else if (granularity === 'month') {
      key = format(date, 'yyyy-MM');
      label = format(date, "MMM ''yy");
      sortKey = new Date(date.getFullYear(), date.getMonth(), 1).getTime();
    } else {
      key = format(date, 'yyyy');
      label = key;
      sortKey = new Date(date.getFullYear(), 0, 1).getTime();
    }

    let b = buckets.get(key);
    if (!b) {
      b = { label, sortKey, primary: [], secondary: [], count: 0 };
      buckets.set(key, b);
    }
    b.count++;

    if (yCol) {
      const n = parseNumericValue(row?.[yCol]);
      if (n !== null) b.primary.push(n);
    }
    if (secCol) {
      const s = parseNumericValue(row?.[secCol]);
      if (s !== null) b.secondary.push(s);
    }
  }

  return Array.from(buckets.entries())
    .sort((a, b) => a[1].sortKey - b[1].sortKey)
    .map(([key, b]) => {
      const val = yCol && agg !== 'count' ? aggregateNumbers(b.primary, agg) : b.count;
      const sec = secCol
        ? aggregateNumbers(b.secondary, agg === 'count' ? 'sum' : agg)
        : undefined;
      return {
        name: b.label,
        rawName: key,
        value: Number(val.toFixed(2)),
        secondary: sec !== undefined ? Number(sec.toFixed(2)) : undefined,
        count: b.count,
        sortKey: b.sortKey,
      };
    });
}

export interface ScatterDatum {
  x: number;
  y: number;
  label?: string;
}

export function computeScatterChartData(
  widget: WidgetConfig,
  filteredRows: DataRow[],
  labelCol?: string
): ScatterDatum[] {
  const xCol = widget.xAxis;
  const yCol = widget.yAxis;
  if (!xCol || !yCol) return [];

  const limit = widget.limit ?? 250;
  const points: ScatterDatum[] = [];
  const step = Math.max(1, Math.floor(filteredRows.length / limit));

  for (let i = 0; i < filteredRows.length && points.length < limit; i += step) {
    const row = filteredRows[i];
    const x = parseNumericValue(row?.[xCol]);
    const y = parseNumericValue(row?.[yCol]);
    if (x === null || y === null) continue;
    points.push({
      x,
      y,
      label: labelCol && row?.[labelCol] ? String(row[labelCol]) : undefined,
    });
  }

  return points;
}
