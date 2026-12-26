import { format } from 'date-fns';
import {
  CategoryDistribution,
  ColumnProfile,
  CorrelationMatrix,
  CorrelationPair,
  DataRow,
  NumericStats,
  SegmentAggregation,
  SegmentRow,
  TimeGranularity,
  TimeSeriesPoint,
  TimeSeriesResult,
} from '../types/analytics';
import { isNullishValue, parseDateValue, parseNumericValue } from '../utils/dataParser';

function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function computeNumericStatistics(
  rows: DataRow[],
  columns: ColumnProfile[]
): NumericStats[] {
  const measureCols = columns.filter((c) => c.role === 'measure');
  const results: NumericStats[] = [];

  for (const col of measureCols) {
    const nums: number[] = [];
    for (let i = 0; i < rows.length; i++) {
      const n = parseNumericValue(rows[i]?.[col.name]);
      if (n !== null) nums.push(n);
    }
    if (nums.length === 0) continue;

    const sorted = [...nums].sort((a, b) => a - b);
    const count = sorted.length;
    let sum = 0;
    for (let i = 0; i < count; i++) sum += sorted[i];
    const mean = sum / count;
    const median = quantile(sorted, 0.5);
    const q1 = quantile(sorted, 0.25);
    const q3 = quantile(sorted, 0.75);
    const iqr = q3 - q1;

    let sqDiffSum = 0;
    let cubeDiffSum = 0;
    for (let i = 0; i < count; i++) {
      const diff = sorted[i] - mean;
      sqDiffSum += diff * diff;
      cubeDiffSum += diff * diff * diff;
    }
    const variance = count > 1 ? sqDiffSum / count : 0;
    const stdDev = Math.sqrt(variance);
    const skewness =
      stdDev > 0 && count > 2 ? cubeDiffSum / count / Math.pow(stdDev, 3) : 0;

    const lowerFence = q1 - 1.5 * iqr;
    const upperFence = q3 + 1.5 * iqr;
    let outlierCount = 0;
    if (iqr > 0) {
      for (let i = 0; i < count; i++) {
        if (sorted[i] < lowerFence || sorted[i] > upperFence) {
          outlierCount++;
        }
      }
    }

    results.push({
      column: col.name,
      count,
      sum,
      mean,
      median,
      stdDev,
      min: sorted[0],
      max: sorted[count - 1],
      q1,
      q3,
      iqr,
      outlierCount,
      skewness: Number(skewness.toFixed(2)),
      isCurrency: col.isCurrency,
      isPercentage: col.isPercentage,
    });
  }

  return results;
}

export function computeCorrelationMatrix(
  rows: DataRow[],
  measures: string[]
): CorrelationMatrix {
  const cols = measures.slice(0, 8);
  const n = cols.length;
  if (n < 2) {
    return { columns: cols, matrix: n === 1 ? [[1]] : [], strongPairs: [] };
  }

  // Pre-extract numeric arrays
  const series: (number | null)[][] = cols.map((colName) =>
    rows.map((r) => parseNumericValue(r?.[colName]))
  );

  const matrix: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  const strongPairs: CorrelationPair[] = [];

  for (let i = 0; i < n; i++) {
    matrix[i][i] = 1;
    for (let j = i + 1; j < n; j++) {
      let count = 0;
      let sumX = 0;
      let sumY = 0;
      let sumXX = 0;
      let sumYY = 0;
      let sumXY = 0;

      const xs = series[i];
      const ys = series[j];
      for (let k = 0; k < rows.length; k++) {
        const x = xs[k];
        const y = ys[k];
        if (x === null || y === null) continue;
        count++;
        sumX += x;
        sumY += y;
        sumXX += x * x;
        sumYY += y * y;
        sumXY += x * y;
      }

      let r = 0;
      if (count >= 5) {
        const num = count * sumXY - sumX * sumY;
        const den = Math.sqrt(
          Math.max(0, (count * sumXX - sumX * sumX) * (count * sumYY - sumY * sumY))
        );
        r = den > 0 ? Number((num / den).toFixed(3)) : 0;
      }

      matrix[i][j] = r;
      matrix[j][i] = r;

      const absR = Math.abs(r);
      if (absR >= 0.4) {
        strongPairs.push({
          colA: cols[i],
          colB: cols[j],
          r,
          strength: absR >= 0.7 ? 'strong' : 'moderate',
          direction: r >= 0 ? 'positive' : 'negative',
        });
      }
    }
  }

  strongPairs.sort((a, b) => Math.abs(b.r) - Math.abs(a.r));

  return { columns: cols, matrix, strongPairs };
}

export function computeDistributions(
  rows: DataRow[],
  columns: ColumnProfile[]
): CategoryDistribution[] {
  const targetCols = columns.filter(
    (c) => c.type === 'categorical' || c.type === 'geographic' || c.type === 'boolean' || c.type === 'year'
  );
  const distributions: CategoryDistribution[] = [];

  for (const col of targetCols) {
    const counts = new Map<string, number>();
    let total = 0;
    for (let i = 0; i < rows.length; i++) {
      const raw = rows[i]?.[col.name];
      if (isNullishValue(raw)) continue;
      const key = String(raw).trim();
      counts.set(key, (counts.get(key) ?? 0) + 1);
      total++;
    }
    if (total === 0) continue;

    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    const topSlice = sorted.slice(0, 10);
    const topSum = topSlice.reduce((acc, [, c]) => acc + c, 0);
    const otherCount = Math.max(0, total - topSum);

    const topValues = topSlice.map(([label, count]) => ({
      label,
      count,
      percent: Number(((count / total) * 100).toFixed(1)),
    }));

    const concentrationTop1 = topValues[0]?.percent ?? 0;
    const concentrationTop3 = Number(
      topValues
        .slice(0, 3)
        .reduce((acc, v) => acc + v.percent, 0)
        .toFixed(1)
    );

    distributions.push({
      column: col.name,
      type: col.type,
      uniqueCount: counts.size,
      topValues,
      otherCount,
      concentrationTop1,
      concentrationTop3,
    });
  }

  return distributions;
}

export function computeTimeSeries(
  rows: DataRow[],
  dateColumns: string[],
  measures: string[]
): TimeSeriesResult | null {
  if (dateColumns.length === 0) return null;
  const dateColumn = dateColumns[0];

  const parsedEntries: { date: Date; row: DataRow }[] = [];
  let minTs = Infinity;
  let maxTs = -Infinity;

  for (let i = 0; i < rows.length; i++) {
    const dt = parseDateValue(rows[i]?.[dateColumn]);
    if (!dt) continue;
    const ts = dt.getTime();
    if (ts < minTs) minTs = ts;
    if (ts > maxTs) maxTs = ts;
    parsedEntries.push({ date: dt, row: rows[i] });
  }

  if (parsedEntries.length < 2) return null;

  const spanDays = Math.max(1, Math.round((maxTs - minTs) / 86400000));
  const granularity: TimeGranularity =
    spanDays <= 90 ? 'day' : spanDays <= 1095 ? 'month' : 'year';

  const activeMeasures = measures.slice(0, 4);
  const buckets = new Map<
    string,
    { sortKey: number; count: number; sums: Record<string, number> }
  >();

  for (const { date, row } of parsedEntries) {
    let key: string;
    let sortKey: number;
    if (granularity === 'day') {
      key = format(date, 'yyyy-MM-dd');
      sortKey = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    } else if (granularity === 'month') {
      key = format(date, 'yyyy-MM');
      sortKey = new Date(date.getFullYear(), date.getMonth(), 1).getTime();
    } else {
      key = format(date, 'yyyy');
      sortKey = new Date(date.getFullYear(), 0, 1).getTime();
    }

    let bucket = buckets.get(key);
    if (!bucket) {
      const sums: Record<string, number> = {};
      for (const m of activeMeasures) sums[m] = 0;
      bucket = { sortKey, count: 0, sums };
      buckets.set(key, bucket);
    }

    bucket.count++;
    for (const m of activeMeasures) {
      const val = parseNumericValue(row?.[m]);
      if (val !== null) bucket.sums[m] += val;
    }
  }

  const points: TimeSeriesPoint[] = Array.from(buckets.entries())
    .sort((a, b) => a[1].sortKey - b[1].sortKey)
    .map(([period, b]) => ({
      period,
      sortKey: b.sortKey,
      count: b.count,
      values: b.sums,
    }));

  return {
    dateColumn,
    granularity,
    minDate: new Date(minTs).toISOString().split('T')[0],
    maxDate: new Date(maxTs).toISOString().split('T')[0],
    spanDays,
    measures: activeMeasures,
    points,
  };
}

export function computeSegmentAggregations(
  rows: DataRow[],
  dimensions: string[],
  measures: string[],
  distributions: CategoryDistribution[]
): SegmentAggregation[] {
  if (dimensions.length === 0 || measures.length === 0) return [];

  // Prefer dimensions with 2..20 unique values for clean segment rankings
  const distMap = new Map(distributions.map((d) => [d.column, d]));
  const rankedDims = [...dimensions]
    .filter((d) => {
      const u = distMap.get(d)?.uniqueCount ?? 0;
      return u >= 2 && u <= 40;
    })
    .slice(0, 4);

  const dimsToUse = rankedDims.length > 0 ? rankedDims : dimensions.slice(0, 2);
  const topMeasures = measures.slice(0, 4);
  const primaryMeasure = topMeasures[0];
  const segments: SegmentAggregation[] = [];

  for (const dim of dimsToUse) {
    const groups = new Map<
      string,
      { count: number; sums: Record<string, number>; counts: Record<string, number> }
    >();

    for (let i = 0; i < rows.length; i++) {
      const rawDim = rows[i]?.[dim];
      if (isNullishValue(rawDim)) continue;
      const segKey = String(rawDim).trim();

      let grp = groups.get(segKey);
      if (!grp) {
        const sums: Record<string, number> = {};
        const counts: Record<string, number> = {};
        for (const m of topMeasures) {
          sums[m] = 0;
          counts[m] = 0;
        }
        grp = { count: 0, sums, counts };
        groups.set(segKey, grp);
      }

      grp.count++;
      for (const m of topMeasures) {
        const val = parseNumericValue(rows[i]?.[m]);
        if (val !== null) {
          grp.sums[m] += val;
          grp.counts[m]++;
        }
      }
    }

    const segRows: SegmentRow[] = Array.from(groups.entries())
      .map(([segment, grp]) => {
        const avgs: Record<string, number> = {};
        for (const m of topMeasures) {
          avgs[m] = grp.counts[m] > 0 ? grp.sums[m] / grp.counts[m] : 0;
        }
        return {
          segment,
          count: grp.count,
          sums: grp.sums,
          avgs,
        };
      })
      .sort((a, b) => (b.sums[primaryMeasure] ?? 0) - (a.sums[primaryMeasure] ?? 0))
      .slice(0, 12);

    if (segRows.length > 0) {
      segments.push({
        dimension: dim,
        primaryMeasure,
        rows: segRows,
      });
    }
  }

  return segments;
}
