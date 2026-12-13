export type ColumnType =
  | 'numeric'
  | 'categorical'
  | 'date'
  | 'boolean'
  | 'id'
  | 'year'
  | 'geographic';

export type ColumnRole = 'measure' | 'dimension' | 'date' | 'identifier' | 'flag';

export type DataRow = Record<string, unknown>;

export interface ColumnProfile {
  name: string;
  type: ColumnType;
  role: ColumnRole;
  totalCount: number;
  nonNullCount: number;
  nullCount: number;
  nullPercent: number;
  uniqueCount: number;
  uniquePercent: number;
  sampleValues: string[];
  isCurrency?: boolean;
  isPercentage?: boolean;
}

export interface DataQualityIssue {
  id: string;
  severity: 'info' | 'warning' | 'error';
  category: 'missing' | 'duplicates' | 'constant' | 'cardinality' | 'outliers';
  column?: string;
  title: string;
  description: string;
  affectedCount: number;
  affectedPercent: number;
}

export interface DataQualityReport {
  totalRowsAnalyzed: number;
  totalColumns: number;
  duplicateRowCount: number;
  duplicateRowPercent: number;
  completenessPercent: number;
  issues: DataQualityIssue[];
}

export interface NumericStats {
  column: string;
  count: number;
  sum: number;
  mean: number;
  median: number;
  stdDev: number;
  min: number;
  max: number;
  q1: number;
  q3: number;
  iqr: number;
  outlierCount: number;
  skewness: number;
  isCurrency?: boolean;
  isPercentage?: boolean;
}

export interface CorrelationPair {
  colA: string;
  colB: string;
  r: number;
  strength: 'strong' | 'moderate' | 'weak';
  direction: 'positive' | 'negative';
}

export interface CorrelationMatrix {
  columns: string[];
  matrix: number[][];
  strongPairs: CorrelationPair[];
}

export interface DistributionEntry {
  label: string;
  count: number;
  percent: number;
}

export interface CategoryDistribution {
  column: string;
  type: ColumnType;
  uniqueCount: number;
  topValues: DistributionEntry[];
  otherCount: number;
  concentrationTop1: number;
  concentrationTop3: number;
}

export type TimeGranularity = 'day' | 'month' | 'year';

export interface TimeSeriesPoint {
  period: string;
  sortKey: number;
  count: number;
  values: Record<string, number>;
}

export interface TimeSeriesResult {
  dateColumn: string;
  granularity: TimeGranularity;
  minDate: string;
  maxDate: string;
  spanDays: number;
  measures: string[];
  points: TimeSeriesPoint[];
}

export interface SegmentRow {
  segment: string;
  count: number;
  sums: Record<string, number>;
  avgs: Record<string, number>;
}

export interface SegmentAggregation {
  dimension: string;
  primaryMeasure: string;
  rows: SegmentRow[];
}

export interface KpiDefinition {
  id: string;
  title: string;
  subtitle: string;
  metricColumn?: string;
  aggregation: 'count' | 'sum' | 'avg' | 'min' | 'max' | 'unique';
  format: 'number' | 'currency' | 'percent' | 'compact';
  value: number;
  deltaLabel?: string;
  palette: ColorPaletteId;
}

export interface InsightItem {
  id: string;
  category: 'correlation' | 'outlier' | 'concentration' | 'trend' | 'quality' | 'distribution';
  severity: 'positive' | 'neutral' | 'warning';
  title: string;
  description: string;
  metricRef?: string;
}

export interface RecommendationItem {
  id: string;
  priority: 'high' | 'medium' | 'low';
  title: string;
  action: string;
  rationale: string;
}

export type ChartType =
  | 'kpi'
  | 'bar'
  | 'horizontal_bar'
  | 'line'
  | 'area'
  | 'pie'
  | 'donut'
  | 'stacked_bar'
  | 'scatter'
  | 'quality_heatmap'
  | 'table';

export type AggregationType = 'sum' | 'avg' | 'count' | 'min' | 'max';

export type ColorPaletteId = 'cobalt' | 'cyan' | 'emerald' | 'amber' | 'violet' | 'rose';

export interface WidgetConfig {
  id: string;
  type: ChartType;
  title: string;
  subtitle?: string;
  xAxis?: string;
  yAxis?: string;
  secondaryMetric?: string;
  aggregation?: AggregationType;
  kpiFormat?: 'number' | 'currency' | 'percent' | 'compact';
  palette: ColorPaletteId;
  showLegend?: boolean;
  showGrid?: boolean;
  limit?: number;
}

export interface GridLayoutItem {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  minH?: number;
}

export interface ResponsiveLayoutMap {
  lg: GridLayoutItem[];
  md: GridLayoutItem[];
  sm: GridLayoutItem[];
  xs: GridLayoutItem[];
}

export interface AnalysisResult {
  analyzedAt: string;
  totalRows: number;
  sampledRowsCount: number;
  columns: ColumnProfile[];
  measures: string[];
  dimensions: string[];
  dateColumns: string[];
  identifiers: string[];
  flags: string[];
  quality: DataQualityReport;
  statistics: NumericStats[];
  correlations: CorrelationMatrix;
  distributions: CategoryDistribution[];
  timeSeries: TimeSeriesResult | null;
  segments: SegmentAggregation[];
  kpis: KpiDefinition[];
  suggestedWidgets: WidgetConfig[];
  suggestedLayouts: ResponsiveLayoutMap;
  insights: InsightItem[];
  recommendations: RecommendationItem[];
  questions: string[];
}

export interface DatasetRecord {
  id: string;
  name: string;
  fileNames: string[];
  fileSizeBytes: number;
  uploadedAt: string;
  totalRows: number;
  sampleRows: DataRow[];
  previewRows: DataRow[];
  columns: ColumnProfile[];
  analysis: AnalysisResult;
  dataRevision?: number;
  lastAnalyzedRevision?: number;
}

export interface DashboardFilters {
  categorical: Record<string, string[]>;
  dateColumn?: string;
  dateStart?: string;
  dateEnd?: string;
  timeGranularity?: 'auto' | 'day' | 'month' | 'year';
}

export interface DashboardRecord {
  id: string;
  title: string;
  description?: string;
  datasetId: string;
  datasetName: string;
  createdAt: string;
  updatedAt: string;
  widgets: WidgetConfig[];
  layouts: ResponsiveLayoutMap;
  filters: DashboardFilters;
  analysisSnapshot: AnalysisResult;
}

export interface SessionDraftSnapshot {
  tabBootId: string;
  dashboardId: string;
  dashboardTitle: string;
  datasetId: string;
  widgets: WidgetConfig[];
  layouts: ResponsiveLayoutMap;
  filters: DashboardFilters;
  savedAt: string;
  changeCount: number;
}

export interface WidgetBlueprint {
  type: ChartType;
  titlePattern: string;
  roleRequirement: 'any' | 'measure' | 'dimension_measure' | 'date_measure' | 'two_measures' | 'dimension';
  palette: ColorPaletteId;
  aggregation?: AggregationType;
  w: number;
  h: number;
}

export interface TemplateRecord {
  id: string;
  name: string;
  description: string;
  category: string;
  isBuiltIn?: boolean;
  createdAt: string;
  usageCount: number;
  widgetBlueprints: WidgetBlueprint[];
}
