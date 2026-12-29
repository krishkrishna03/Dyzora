import {
  CategoryDistribution,
  CorrelationMatrix,
  DataQualityReport,
  NumericStats,
  RecommendationItem,
  SegmentAggregation,
  TimeSeriesResult,
} from '../types/analytics';

export function generateRecommendationsAndQuestions(params: {
  measures: string[];
  dimensions: string[];
  statistics: NumericStats[];
  correlations: CorrelationMatrix;
  distributions: CategoryDistribution[];
  timeSeries: TimeSeriesResult | null;
  segments: SegmentAggregation[];
  quality: DataQualityReport;
}): { recommendations: RecommendationItem[]; questions: string[] } {
  const {
    measures,
    dimensions,
    statistics,
    correlations,
    distributions,
    timeSeries,
    segments,
    quality,
  } = params;

  const recommendations: RecommendationItem[] = [];
  const questions: string[] = [];

  // Quality recommendation
  const missingIssue = quality.issues.find((i) => i.category === 'missing');
  if (missingIssue) {
    recommendations.push({
      id: 'rec-quality-missing',
      priority: 'high',
      title: `Standardize collection for ${missingIssue.column ?? 'incomplete fields'}`,
      action: `Impute or filter out the ${missingIssue.affectedPercent}% missing entries in ${missingIssue.column ?? 'affected columns'} before executive reporting.`,
      rationale: 'Missing records can skew segment averages and underestimate total sums.',
    });
  }

  // Outlier recommendation
  const skewedStat = statistics.find((s) => s.outlierCount > 5 || Math.abs(s.skewness) > 1.2);
  if (skewedStat) {
    recommendations.push({
      id: 'rec-outliers-median',
      priority: 'medium',
      title: `Benchmark ${skewedStat.column.replace(/_/g, ' ')} using median alongside mean`,
      action: `Switch KPIs or segment comparisons to median or inspect the ${skewedStat.outlierCount} outlier rows separately.`,
      rationale: `Distribution skewness (${skewedStat.skewness}) indicates extreme values are pulling the arithmetic mean.`,
    });
  }

  // Concentration recommendation
  const concentrated = distributions.find((d) => d.concentrationTop1 >= 40);
  if (concentrated && concentrated.topValues[0]) {
    recommendations.push({
      id: 'rec-diversify-segment',
      priority: 'medium',
      title: `Reduce concentration risk in ${concentrated.column.replace(/_/g, ' ')}`,
      action: `Evaluate growth opportunities outside ${concentrated.topValues[0].label} (${concentrated.concentrationTop1}% of volume) using the dashboard slicers.`,
      rationale: 'Heavy reliance on a single category or region increases vulnerability to seasonal shifts.',
    });
  }

  // Correlation lever
  if (correlations.strongPairs.length > 0) {
    const pair = correlations.strongPairs[0];
    recommendations.push({
      id: 'rec-correlation-driver',
      priority: 'high',
      title: `Monitor ${pair.colA.replace(/_/g, ' ')} as a leading lever for ${pair.colB.replace(/_/g, ' ')}`,
      action: `Use the scatter plot and filter controls to isolate segments where ${pair.colA.replace(/_/g, ' ')} and ${pair.colB.replace(/_/g, ' ')} diverge.`,
      rationale: `Strong statistical coupling (r = ${pair.r.toFixed(2)}) suggests operational changes in one directly impact the other.`,
    });
  }

  // Fallback general recommendation
  if (recommendations.length < 2 && segments.length > 0) {
    const seg = segments[0];
    recommendations.push({
      id: 'rec-segment-benchmark',
      priority: 'low',
      title: `Compare underperforming ${seg.dimension.replace(/_/g, ' ')} cohorts`,
      action: `Filter the dashboard to the bottom 3 ${seg.dimension.replace(/_/g, ' ')} segments to audit conversion and unit economics.`,
      rationale: 'Cross-segment benchmarking surfaces repeatable operational practices from top performers.',
    });
  }

  // Tailored analytical questions
  if (segments.length > 0 && measures.length > 0) {
    const seg = segments[0];
    questions.push(
      `What drives the performance gap between ${seg.rows[0]?.segment ?? 'the top group'} and lower-ranked ${seg.dimension.replace(/_/g, ' ')} segments in ${seg.primaryMeasure.replace(/_/g, ' ')}?`
    );
  }
  if (timeSeries && measures.length > 0) {
    questions.push(
      `Are seasonal spikes in ${measures[0].replace(/_/g, ' ')} across ${timeSeries.dateColumn} consistent across every ${dimensions[0]?.replace(/_/g, ' ') ?? 'category'}?`
    );
  }
  if (correlations.strongPairs.length > 0) {
    const p = correlations.strongPairs[0];
    questions.push(
      `Does the relationship between ${p.colA.replace(/_/g, ' ')} and ${p.colB.replace(/_/g, ' ')} (r = ${p.r.toFixed(2)}) hold true when filtering out outliers?`
    );
  }
  if (dimensions.length >= 2 && measures.length > 0) {
    questions.push(
      `Which combination of ${dimensions[0].replace(/_/g, ' ')} and ${dimensions[1].replace(/_/g, ' ')} yields the highest average ${measures[0].replace(/_/g, ' ')}?`
    );
  }
  if (questions.length < 3 && measures.length > 0) {
    questions.push(
      `How would excluding the top 5% extreme values change the baseline average of ${measures[0].replace(/_/g, ' ')}?`
    );
  }

  return {
    recommendations: recommendations.slice(0, 4),
    questions: questions.slice(0, 4),
  };
}
