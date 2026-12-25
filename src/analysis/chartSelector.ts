import {
  CategoryDistribution,
  ColumnProfile,
  CorrelationMatrix,
  GridLayoutItem,
  KpiDefinition,
  NumericStats,
  ResponsiveLayoutMap,
  TimeSeriesResult,
  WidgetConfig,
} from '../types/analytics';
import { PALETTE_ROTATION } from '../utils/formatters';

export interface ChartSelectionOutput {
  widgets: WidgetConfig[];
  layouts: ResponsiveLayoutMap;
}

export function buildDefaultResponsiveLayouts(widgets: WidgetConfig[]): ResponsiveLayoutMap {
  const lg: GridLayoutItem[] = [];
  const md: GridLayoutItem[] = [];
  const sm: GridLayoutItem[] = [];
  const xs: GridLayoutItem[] = [];

  const kpis = widgets.filter((w) => w.type === 'kpi');
  const others = widgets.filter((w) => w.type !== 'kpi');

  // KPIs sit across top row: 4-across on lg (w=3 each), 2-across on md (w=4 each)
  kpis.forEach((w, idx) => {
    lg.push({ i: w.id, x: (idx % 4) * 3, y: Math.floor(idx / 4) * 2, w: 3, h: 2, minW: 2, minH: 2 });
    md.push({ i: w.id, x: (idx % 2) * 4, y: Math.floor(idx / 2) * 2, w: 4, h: 2, minW: 2, minH: 2 });
    sm.push({ i: w.id, x: (idx % 2) * 2, y: Math.floor(idx / 2) * 2, w: 2, h: 2, minW: 2, minH: 2 });
    xs.push({ i: w.id, x: 0, y: idx * 2, w: 2, h: 2, minW: 2, minH: 2 });
  });

  const kpiRowsMd = Math.ceil(kpis.length / 2) * 2;
  const kpiRowsSm = Math.ceil(kpis.length / 2) * 2;
  const kpiRowsXs = kpis.length * 2;

  let curY_lg = Math.ceil(kpis.length / 4) * 2;
  let curY_md = kpiRowsMd;
  let curX_md = 0;
  let curY_sm = kpiRowsSm;
  let curY_xs = kpiRowsXs;
  let desktopRowIndex = 0;

  const placeResponsiveWidget = (
    widget: WidgetConfig,
    isFullSpan: boolean,
    mdWidth = 4
  ) => {
    const h = widget.type === 'table' ? 5 : 4;
    const wMd = isFullSpan ? 8 : mdWidth;
    if (curX_md + wMd > 8) {
      curX_md = 0;
      curY_md += h;
    }
    md.push({ i: widget.id, x: curX_md, y: curY_md, w: wMd, h, minW: 3, minH: 3 });
    curX_md += wMd;
    if (curX_md >= 8) {
      curX_md = 0;
      curY_md += h;
    }

    sm.push({ i: widget.id, x: 0, y: curY_sm, w: 4, h, minW: 2, minH: 3 });
    curY_sm += h;

    xs.push({ i: widget.id, x: 0, y: curY_xs, w: 2, h, minW: 2, minH: 3 });
    curY_xs += h;
  };

  for (let idx = 0; idx < others.length;) {
    const w = others[idx];
    const isTable = w.type === 'table';
    const isFullSpan = isTable || w.type === 'quality_heatmap';
    if (isFullSpan) {
      const hLg = isTable ? 5 : 4;
      lg.push({ i: w.id, x: 0, y: curY_lg, w: 12, h: hLg, minW: 3, minH: 3 });
      curY_lg += hLg;
      desktopRowIndex += 1;
      placeResponsiveWidget(w, true);
      idx += 1;
    } else {
      const isHeroTrend = idx === 0 && (w.type === 'area' || w.type === 'line');
      let rowWidgets: WidgetConfig[];
      let rowWidths: number[];

      if (
        isHeroTrend &&
        idx + 1 < others.length &&
        others[idx + 1].type !== 'table' &&
        others[idx + 1].type !== 'quality_heatmap'
      ) {
        rowWidgets = others.slice(idx, idx + 2);
        rowWidths = [8, 4];
      } else {
        let runLength = 0;
        while (
          idx + runLength < others.length &&
          others[idx + runLength].type !== 'table' &&
          others[idx + runLength].type !== 'quality_heatmap'
        ) {
          runLength += 1;
        }

        const useThreeColumnRow = runLength >= 3 && desktopRowIndex % 2 === 1;
        const rowCount = useThreeColumnRow ? 3 : Math.min(runLength, 2);
        rowWidgets = others.slice(idx, idx + rowCount);
        rowWidths =
          rowCount === 1
            ? [12]
            : rowCount === 3
              ? [4, 4, 4]
              : desktopRowIndex % 2 === 0
                ? [7, 5]
                : [5, 7];
      }

      const mdWidths =
        rowWidgets.length === 1
          ? [8]
          : rowWidgets.length === 3
            ? [5, 3, 8]
            : isHeroTrend || desktopRowIndex % 2 === 0
              ? [5, 3]
              : [3, 5];
      let x = 0;
      rowWidgets.forEach((rowWidget, rowIdx) => {
        const width = rowWidths[rowIdx];
        lg.push({
          i: rowWidget.id,
          x,
          y: curY_lg,
          w: width,
          h: isHeroTrend ? 5 : 4,
          minW: 3,
          minH: 3,
        });
        x += width;
        placeResponsiveWidget(rowWidget, false, mdWidths[rowIdx]);
      });
      curY_lg += isHeroTrend ? 5 : 4;
      desktopRowIndex += 1;
      idx += rowWidgets.length;
    }
  }

  return { lg, md, sm, xs };
}

export function selectDashboardCharts(params: {
  kpis: KpiDefinition[];
  columns: ColumnProfile[];
  measures: string[];
  dimensions: string[];
  distributions: CategoryDistribution[];
  timeSeries: TimeSeriesResult | null;
  correlations: CorrelationMatrix;
  statistics: NumericStats[];
}): ChartSelectionOutput {
  const {
    kpis,
    measures,
    dimensions,
    distributions,
    timeSeries,
    correlations,
    statistics,
  } = params;

  const widgets: WidgetConfig[] = [];
  let paletteIdx = 0;
  const nextPalette = () => PALETTE_ROTATION[paletteIdx++ % PALETTE_ROTATION.length];

  // 1. KPI cards
  kpis.forEach((kpi) => {
    widgets.push({
      id: kpi.id,
      type: 'kpi',
      title: kpi.title,
      subtitle: kpi.subtitle,
      yAxis: kpi.metricColumn,
      aggregation: kpi.aggregation === 'unique' ? 'count' : kpi.aggregation,
      kpiFormat: kpi.format,
      palette: kpi.palette,
    });
  });

  const usedPairs = new Set<string>();
  const rankableDims = distributions
    .filter((d) => d.uniqueCount >= 2 && d.uniqueCount <= 25)
    .map((d) => d.column);
  const availableDims = rankableDims.length > 0 ? rankableDims : dimensions;

  // 2. Time series chart (Area) if date column exists
  if (timeSeries && timeSeries.points.length >= 2) {
    const primaryMeasure = measures[0];
    const secondaryMeasure = measures.length > 1 ? measures[1] : undefined;
    widgets.push({
      id: 'chart-trend-primary',
      type: 'area',
      title: primaryMeasure
        ? `${primaryMeasure.replace(/_/g, ' ')} Over Time`
        : 'Record Volume Over Time',
      subtitle: `Aggregated by ${timeSeries.granularity} (${timeSeries.dateColumn.replace(/_/g, ' ')})`,
      xAxis: timeSeries.dateColumn,
      yAxis: primaryMeasure,
      secondaryMetric: secondaryMeasure,
      aggregation: 'sum',
      palette: nextPalette(),
      showLegend: Boolean(secondaryMeasure),
      showGrid: true,
    });
    if (primaryMeasure) {
      usedPairs.add(`${timeSeries.dateColumn}::${primaryMeasure}`);
    }
  }

  // 3. Category vs Primary Measure Horizontal Bar Chart (cleaner for category names!)
  if (availableDims.length > 0 && measures.length > 0) {
    const dim0 = availableDims[0];
    const meas0 = measures[0];
    usedPairs.add(`${dim0}::${meas0}`);
    widgets.push({
      id: 'chart-bar-primary',
      type: 'horizontal_bar',
      title: `${meas0.replace(/_/g, ' ')} by ${dim0.replace(/_/g, ' ')}`,
      subtitle: `Top segments ranked by total ${meas0.replace(/_/g, ' ')}`,
      xAxis: dim0,
      yAxis: meas0,
      aggregation: 'sum',
      palette: nextPalette(),
      showLegend: false,
      showGrid: true,
      limit: 8,
    });
  } else if (availableDims.length > 0) {
    const dim0 = availableDims[0];
    widgets.push({
      id: 'chart-bar-count',
      type: 'horizontal_bar',
      title: `Records by ${dim0.replace(/_/g, ' ')}`,
      subtitle: 'Frequency distribution across top categories',
      xAxis: dim0,
      aggregation: 'count',
      palette: nextPalette(),
      showLegend: false,
      showGrid: true,
      limit: 8,
    });
  }

  // 4. Donut Share Distribution (rotate to a different dimension)
  const donutDim =
    availableDims.find((d) => {
      const dist = distributions.find((item) => item.column === d);
      return dist && dist.uniqueCount >= 2 && dist.uniqueCount <= 8 && d !== availableDims[0];
    }) ?? availableDims[1] ?? availableDims[0];

  if (donutDim) {
    const measForDonut = measures[1] ?? measures[0];
    const pairKey = `${donutDim}::${measForDonut ?? 'count'}`;
    if (!usedPairs.has(pairKey) || availableDims.length === 1) {
      usedPairs.add(pairKey);
      widgets.push({
        id: 'chart-donut-share',
        type: 'donut',
        title: measForDonut
          ? `${measForDonut.replace(/_/g, ' ')} Share by ${donutDim.replace(/_/g, ' ')}`
          : `Distribution of ${donutDim.replace(/_/g, ' ')}`,
        subtitle: 'Click any slice to cross-filter dashboard',
        xAxis: donutDim,
        yAxis: measForDonut,
        aggregation: measForDonut ? 'sum' : 'count',
        palette: nextPalette(),
        showLegend: true,
        limit: 6,
      });
    }
  }

  // 5. Stacked Bar comparing two metrics across another dimension
  if (availableDims.length > 0 && measures.length >= 2) {
    const stackDim = availableDims[2] ?? availableDims[1] ?? availableDims[0];
    const mA = measures[0];
    const mB = measures[1];
    widgets.push({
      id: 'chart-stacked-metrics',
      type: 'stacked_bar',
      title: `${mA.replace(/_/g, ' ')} vs ${mB.replace(/_/g, ' ')} by ${stackDim.replace(/_/g, ' ')}`,
      subtitle: 'Dual-metric comparison by segment',
      xAxis: stackDim,
      yAxis: mA,
      secondaryMetric: mB,
      aggregation: 'sum',
      palette: nextPalette(),
      showLegend: true,
      showGrid: true,
      limit: 8,
    });
  }

  // 6. Scatter Plot for strongest correlation pair
  if (measures.length >= 2) {
    const bestPair = correlations.strongPairs[0];
    const xCol = bestPair ? bestPair.colA : measures[0];
    const yCol = bestPair ? bestPair.colB : measures[Math.min(2, measures.length - 1)] || measures[1];
    widgets.push({
      id: 'chart-scatter-corr',
      type: 'scatter',
      title: `${xCol.replace(/_/g, ' ')} vs ${yCol.replace(/_/g, ' ')}`,
      subtitle: bestPair
        ? `Pearson correlation r = ${bestPair.r} (${bestPair.strength} ${bestPair.direction})`
        : 'Bivariate distribution across retained rows',
      xAxis: xCol,
      yAxis: yCol,
      palette: nextPalette(),
      showGrid: true,
      limit: 250,
    });
  }

  // 7. Secondary Line Chart if time series exists and there is a 3rd measure
  if (timeSeries && timeSeries.points.length >= 2 && measures.length >= 3) {
    const m3 = measures[2];
    const stat3 = statistics.find((s) => s.column === m3);
    widgets.push({
      id: 'chart-line-secondary',
      type: 'line',
      title: `${m3.replace(/_/g, ' ')} Trend`,
      subtitle: `${stat3?.isPercentage ? 'Average percentage' : 'Mean value'} over ${timeSeries.dateColumn.replace(/_/g, ' ')}`,
      xAxis: timeSeries.dateColumn,
      yAxis: m3,
      aggregation: stat3?.isPercentage ? 'avg' : 'sum',
      palette: nextPalette(),
      showLegend: false,
      showGrid: true,
    });
  }

  // 8. D3 Data Quality Heatmap
  widgets.push({
    id: 'chart-quality-heatmap',
    type: 'quality_heatmap',
    title: 'Data Quality Heatmap',
    subtitle: 'Missing values, duplicates, and statistical outliers across columns',
    palette: 'cobalt',
    limit: 16,
  });

  // 9. Data Table Preview
  widgets.push({
    id: 'chart-data-table',
    type: 'table',
    title: 'Dataset Records',
    subtitle: 'Search, sort, and inspect rows matching active filters',
    palette: 'cobalt',
    limit: 50,
  });

  const layouts = buildDefaultResponsiveLayouts(widgets);
  return { widgets, layouts };
}
