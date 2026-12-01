import {
  CategoryDistribution,
  KpiDefinition,
  NumericStats,
  TimeSeriesResult,
} from '../types/datavision';
import { PALETTE_ROTATION } from '../utils/formatters';

export function generateKpis(params: {
  totalRows: number;
  sampledRowsCount: number;
  statistics: NumericStats[];
  distributions: CategoryDistribution[];
  timeSeries: TimeSeriesResult | null;
}): KpiDefinition[] {
  const { totalRows, sampledRowsCount, statistics, distributions, timeSeries } = params;
  const scaleRatio = sampledRowsCount > 0 ? totalRows / sampledRowsCount : 1;
  const kpis: KpiDefinition[] = [];

  // 1. Total Records KPI
  kpis.push({
    id: 'kpi-total-records',
    title: 'Total Records',
    subtitle: timeSeries
      ? `${timeSeries.minDate} to ${timeSeries.maxDate}`
      : 'Full uploaded dataset',
    aggregation: 'count',
    format: 'compact',
    value: totalRows,
    deltaLabel: `${statistics.length} measures profiled`,
    palette: 'cobalt',
  });

  // 2. Up to 3 top numeric measure KPIs
  const topStats = statistics.slice(0, 3);
  topStats.forEach((stat, idx) => {
    const palette = PALETTE_ROTATION[(idx + 1) % PALETTE_ROTATION.length];
    const isRate = stat.isPercentage;
    const format: KpiDefinition['format'] = stat.isCurrency
      ? 'currency'
      : stat.isPercentage
        ? 'percent'
        : 'compact';

    if (isRate) {
      kpis.push({
        id: `kpi-avg-${stat.column}`,
        title: `Avg ${stat.column.replace(/_/g, ' ')}`,
        subtitle: `Range ${stat.min.toFixed(1)}% – ${stat.max.toFixed(1)}%`,
        metricColumn: stat.column,
        aggregation: 'avg',
        format: 'percent',
        value: stat.mean,
        deltaLabel: `Median ${stat.median.toFixed(1)}%`,
        palette,
      });
    } else {
      const scaledSum = stat.sum * scaleRatio;
      kpis.push({
        id: `kpi-sum-${stat.column}`,
        title: `Total ${stat.column.replace(/_/g, ' ')}`,
        subtitle: `Avg ${stat.isCurrency ? '$' : ''}${stat.mean.toLocaleString('en-US', { maximumFractionDigits: 1 })} per row`,
        metricColumn: stat.column,
        aggregation: 'sum',
        format,
        value: scaledSum,
        deltaLabel: `Peak ${stat.isCurrency ? '$' : ''}${stat.max.toLocaleString('en-US', { maximumFractionDigits: 0 })}`,
        palette,
      });
    }
  });

  // 3. If fewer than 4 KPIs, add average of first measure or top segment share
  if (kpis.length < 4 && statistics.length > 0) {
    const primary = statistics[0];
    kpis.push({
      id: `kpi-mean-${primary.column}`,
      title: `Mean ${primary.column.replace(/_/g, ' ')}`,
      subtitle: `Median ${primary.median.toLocaleString('en-US', { maximumFractionDigits: 1 })}`,
      metricColumn: primary.column,
      aggregation: 'avg',
      format: primary.isCurrency ? 'currency' : 'number',
      value: primary.mean,
      deltaLabel: `${primary.outlierCount} outliers`,
      palette: 'cyan',
    });
  } else if (kpis.length < 4 && distributions.length > 0) {
    const dist = distributions[0];
    const top = dist.topValues[0];
    if (top) {
      kpis.push({
        id: `kpi-top-${dist.column}`,
        title: `Leading ${dist.column.replace(/_/g, ' ')}`,
        subtitle: top.label,
        aggregation: 'unique',
        format: 'percent',
        value: top.percent,
        deltaLabel: `${dist.uniqueCount} unique values`,
        palette: 'emerald',
      });
    }
  }

  return kpis.slice(0, 4);
}
