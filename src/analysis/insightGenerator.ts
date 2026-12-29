import {
  CategoryDistribution,
  CorrelationMatrix,
  DataQualityReport,
  InsightItem,
  NumericStats,
  SegmentAggregation,
  TimeSeriesResult,
} from '../types/analytics';
import { formatNumber } from '../utils/formatters';

export function generateInsights(params: {
  totalRows: number;
  statistics: NumericStats[];
  correlations: CorrelationMatrix;
  distributions: CategoryDistribution[];
  timeSeries: TimeSeriesResult | null;
  segments: SegmentAggregation[];
  quality: DataQualityReport;
}): InsightItem[] {
  const {
    totalRows,
    statistics,
    correlations,
    distributions,
    timeSeries,
    segments,
    quality,
  } = params;

  const insights: InsightItem[] = [];

  // 1. Strongest correlation
  if (correlations.strongPairs.length > 0) {
    const top = correlations.strongPairs[0];
    insights.push({
      id: 'insight-correlation-top',
      category: 'correlation',
      severity: Math.abs(top.r) >= 0.7 ? 'positive' : 'neutral',
      title: `${top.strength === 'strong' ? 'Strong' : 'Moderate'} ${top.direction} correlation between ${top.colA.replace(/_/g, ' ')} and ${top.colB.replace(/_/g, ' ')}`,
      description: `Pearson r = ${top.r.toFixed(2)}. As ${top.colA.replace(/_/g, ' ')} increases, ${top.colB.replace(/_/g, ' ')} tends to ${top.direction === 'positive' ? 'rise proportionally' : 'decline'}.`,
      metricRef: `r = ${top.r.toFixed(2)}`,
    });
  }

  // 2. Time series trajectory
  if (timeSeries && timeSeries.points.length >= 3 && timeSeries.measures.length > 0) {
    const m = timeSeries.measures[0];
    const pts = timeSeries.points;
    const first = pts[0].values[m] ?? 0;
    const last = pts[pts.length - 1].values[m] ?? 0;
    let peakPt = pts[0];
    for (const p of pts) {
      if ((p.values[m] ?? 0) > (peakPt.values[m] ?? 0)) peakPt = p;
    }

    if (first > 0) {
      const pctChange = ((last - first) / first) * 100;
      const direction = pctChange >= 0 ? 'grew' : 'declined';
      insights.push({
        id: 'insight-timeseries-trend',
        category: 'trend',
        severity: pctChange >= 0 ? 'positive' : 'warning',
        title: `${m.replace(/_/g, ' ')} ${direction} ${Math.abs(pctChange).toFixed(1)}% across the observed timeline`,
        description: `From ${pts[0].period} to ${pts[pts.length - 1].period} (${timeSeries.granularity}ly granularity), peak performance occurred in ${peakPt.period}.`,
        metricRef: `${pctChange >= 0 ? '+' : ''}${pctChange.toFixed(1)}%`,
      });
    }
  }

  // 3. Dominant segment concentration
  if (segments.length > 0 && segments[0].rows.length >= 2) {
    const seg = segments[0];
    const m = seg.primaryMeasure;
    const total = seg.rows.reduce((acc, r) => acc + (r.sums[m] ?? 0), 0);
    const topRow = seg.rows[0];
    const topShare = total > 0 ? ((topRow.sums[m] ?? 0) / total) * 100 : 0;
    const stat = statistics.find((s) => s.column === m);

    insights.push({
      id: 'insight-segment-leader',
      category: 'concentration',
      severity: topShare >= 50 ? 'warning' : 'neutral',
      title: `${topRow.segment} leads ${seg.dimension.replace(/_/g, ' ')} in ${m.replace(/_/g, ' ')}`,
      description: `${topRow.segment} contributes ${topShare.toFixed(1)}% (${formatNumber(topRow.sums[m], stat?.isCurrency ? 'currency' : 'compact')}) across ${topRow.count.toLocaleString()} records.`,
      metricRef: `${topShare.toFixed(1)}% share`,
    });
  } else if (distributions.length > 0) {
    const geoOrCat = distributions.find((d) => d.type === 'geographic') ?? distributions[0];
    if (geoOrCat.topValues.length > 0) {
      const top = geoOrCat.topValues[0];
      insights.push({
        id: 'insight-dist-concentration',
        category: 'distribution',
        severity: geoOrCat.concentrationTop1 >= 55 ? 'warning' : 'neutral',
        title: `${geoOrCat.column.replace(/_/g, ' ')} concentration led by ${top.label}`,
        description: `${top.label} accounts for ${top.percent}% of all ${totalRows.toLocaleString()} records, while the top 3 groups cover ${geoOrCat.concentrationTop3}%.`,
        metricRef: `${top.percent}%`,
      });
    }
  }

  // 4. Outliers & skewness
  const outlierStats = statistics
    .filter((s) => s.outlierCount > 0)
    .sort((a, b) => b.outlierCount - a.outlierCount);

  if (outlierStats.length > 0) {
    const s = outlierStats[0];
    const pct = ((s.outlierCount / Math.max(s.count, 1)) * 100).toFixed(1);
    insights.push({
      id: 'insight-outliers',
      category: 'outlier',
      severity: Number(pct) >= 5 ? 'warning' : 'neutral',
      title: `${s.outlierCount.toLocaleString()} statistical outliers detected in ${s.column.replace(/_/g, ' ')}`,
      description: `${pct}% of values fall outside the 1.5×IQR fence (Q1 ${formatNumber(s.q1, s.isCurrency ? 'currency' : 'number')} to Q3 ${formatNumber(s.q3, s.isCurrency ? 'currency' : 'number')}), pulling the mean (${formatNumber(s.mean, s.isCurrency ? 'currency' : 'number')}) away from the median (${formatNumber(s.median, s.isCurrency ? 'currency' : 'number')}).`,
      metricRef: `${s.outlierCount} outliers`,
    });
  }

  // 5. Data quality warning
  if (quality.issues.length > 0) {
    const topIssue = quality.issues[0];
    insights.push({
      id: 'insight-quality',
      category: 'quality',
      severity: topIssue.severity === 'error' ? 'warning' : 'neutral',
      title: topIssue.title,
      description: `${topIssue.description} Overall dataset completeness is ${quality.completenessPercent}%.`,
      metricRef: `${quality.completenessPercent}% complete`,
    });
  } else {
    insights.push({
      id: 'insight-quality-clean',
      category: 'quality',
      severity: 'positive',
      title: 'High structural data completeness verified',
      description: `All ${quality.totalColumns} columns passed missing-value and duplicate checks with ${quality.completenessPercent}% cell completeness.`,
      metricRef: `${quality.completenessPercent}% complete`,
    });
  }

  return insights;
}
