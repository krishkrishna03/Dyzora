import { AnalysisResult, DataRow } from '../types/analytics';
import { selectDashboardCharts } from './chartSelector';
import { evaluateDataQuality } from './dataQuality';
import { generateInsights } from './insightGenerator';
import { generateKpis } from './kpiGenerator';
import { profileAndClassifyColumns } from './profiler';
import { generateRecommendationsAndQuestions } from './recommendationGenerator';
import {
  computeCorrelationMatrix,
  computeDistributions,
  computeNumericStatistics,
  computeSegmentAggregations,
  computeTimeSeries,
} from './statistics';

export function runAnalysisEngine(params: {
  sampleRows: DataRow[];
  totalRows: number;
  columnNames?: string[];
}): AnalysisResult {
  const { sampleRows, totalRows, columnNames } = params;
  const analysisRows = sampleRows;

  // 1. Profile & Classify
  const classification = profileAndClassifyColumns(analysisRows, columnNames);

  // 2. Data Quality
  const quality = evaluateDataQuality(analysisRows, classification.columns);

  // 3. Statistics, Correlations, Distributions, Time Series, Segments
  const statistics = computeNumericStatistics(analysisRows, classification.columns);
  const correlations = computeCorrelationMatrix(analysisRows, classification.measures);
  const distributions = computeDistributions(analysisRows, classification.columns);
  const timeSeries = computeTimeSeries(
    analysisRows,
    classification.dateColumns,
    classification.measures
  );
  const segments = computeSegmentAggregations(
    analysisRows,
    classification.dimensions,
    classification.measures,
    distributions
  );

  // 4. KPIs
  const kpis = generateKpis({
    totalRows,
    statistics,
    distributions,
    timeSeries,
  });

  // 5. Auto-selected Charts & Grid Layout
  const { widgets: suggestedWidgets, layouts: suggestedLayouts } = selectDashboardCharts({
    kpis,
    columns: classification.columns,
    measures: classification.measures,
    dimensions: classification.dimensions,
    distributions,
    timeSeries,
    correlations,
    statistics,
  });

  // 6. Insights & Recommendations
  const insights = generateInsights({
    totalRows,
    statistics,
    correlations,
    distributions,
    timeSeries,
    segments,
    quality,
  });

  const { recommendations, questions } = generateRecommendationsAndQuestions({
    measures: classification.measures,
    dimensions: classification.dimensions,
    statistics,
    correlations,
    distributions,
    timeSeries,
    segments,
    quality,
  });

  return {
    analyzedAt: new Date().toISOString(),
    totalRows,
    sampledRowsCount: analysisRows.length,
    columns: classification.columns,
    measures: classification.measures,
    dimensions: classification.dimensions,
    dateColumns: classification.dateColumns,
    identifiers: classification.identifiers,
    flags: classification.flags,
    quality,
    statistics,
    correlations,
    distributions,
    timeSeries,
    segments,
    kpis,
    suggestedWidgets,
    suggestedLayouts,
    insights,
    recommendations,
    questions,
  };
}
