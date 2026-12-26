import { AnalysisResult, ChartType, WidgetConfig } from '../types/analytics';
import { PALETTE_ROTATION } from './formatters';

export function suggestNewWidgetConfig(
  analysis: AnalysisResult,
  existingWidgets: WidgetConfig[],
  preferredType?: ChartType
): WidgetConfig {
  const id = `widget-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const palette = PALETTE_ROTATION[existingWidgets.length % PALETTE_ROTATION.length];
  const { measures, dimensions, dateColumns } = analysis;

  const type: ChartType =
    preferredType ??
    (dateColumns.length > 0 && measures.length > 0
      ? 'line'
      : dimensions.length > 0 && measures.length > 0
        ? 'bar'
        : measures.length >= 2
          ? 'scatter'
          : 'table');

  if (type === 'kpi') {
    const meas = measures[existingWidgets.length % Math.max(measures.length, 1)];
    return {
      id,
      type: 'kpi',
      title: meas ? `Total ${meas.replace(/_/g, ' ')}` : 'Filtered Record Count',
      subtitle: meas ? `Sum of ${meas}` : 'Active dataset rows',
      yAxis: meas,
      aggregation: meas ? 'sum' : 'count',
      palette,
    };
  }

  if (type === 'scatter') {
    const xAxis = measures[0];
    const yAxis = measures[1] ?? measures[0];
    return {
      id,
      type: 'scatter',
      title: xAxis && yAxis ? `${xAxis} vs ${yAxis}` : 'Scatter Correlation',
      subtitle: 'Bivariate distribution',
      xAxis,
      yAxis,
      palette,
      showGrid: true,
      limit: 250,
    };
  }

  if (type === 'line' || type === 'area') {
    const xAxis = dateColumns[0] ?? dimensions[0];
    const yAxis = measures[0];
    return {
      id,
      type,
      title: yAxis ? `${yAxis.replace(/_/g, ' ')} Trend` : 'Record Trend',
      subtitle: xAxis ? `Across ${xAxis}` : undefined,
      xAxis,
      yAxis,
      aggregation: yAxis ? 'sum' : 'count',
      palette,
      showGrid: true,
      showLegend: false,
    };
  }

  if (type === 'quality_heatmap') {
    return {
      id,
      type: 'quality_heatmap',
      title: 'Data Quality Heatmap',
      subtitle: 'Missing values, duplicates, and IQR outliers across columns',
      palette,
      limit: 16,
    };
  }

  if (type === 'table') {
    return {
      id,
      type: 'table',
      title: 'Filtered Data Preview',
      subtitle: 'Live table slice',
      palette,
      limit: 50,
    };
  }

  const dim = dimensions[existingWidgets.length % Math.max(dimensions.length, 1)];
  const meas = measures[0];
  const sec = type === 'stacked_bar' && measures.length > 1 ? measures[1] : undefined;

  return {
    id,
    type,
    title: meas && dim ? `${meas.replace(/_/g, ' ')} by ${dim.replace(/_/g, ' ')}` : 'Category Breakdown',
    subtitle: dim ? `Grouped by ${dim}` : undefined,
    xAxis: dim,
    yAxis: meas,
    secondaryMetric: sec,
    aggregation: meas ? 'sum' : 'count',
    palette,
    showLegend: type === 'pie' || type === 'donut' || type === 'stacked_bar',
    showGrid: type !== 'pie' && type !== 'donut',
    limit: type === 'pie' || type === 'donut' ? 7 : 10,
  };
}
