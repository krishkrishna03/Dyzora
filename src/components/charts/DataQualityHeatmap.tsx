import * as d3 from 'd3';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ColumnProfile, DataRow } from '../../types/analytics';
import { parseNumericValue } from '../../utils/dataParser';

export interface DataQualityHeatmapProps {
  rows: DataRow[];
  columns: ColumnProfile[];
  maxColumns?: number;
  compact?: boolean;
  onSelectColumn?: (columnName: string) => void;
}

type QualityMetricKey = 'missing' | 'duplicates' | 'outliers';

interface HeatmapCellDatum {
  column: string;
  colRole: string;
  colType: string;
  metric: QualityMetricKey;
  metricLabel: string;
  percent: number;
  count: number;
  totalEvaluated: number;
  applicable: boolean;
  severity: 'clean' | 'low' | 'warning' | 'critical';
}

const METRIC_ROWS: { key: QualityMetricKey; label: string }[] = [
  { key: 'missing', label: 'Missing Values' },
  { key: 'duplicates', label: 'Duplicates' },
  { key: 'outliers', label: 'Outliers (IQR)' },
];

function computeQuantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] * (1 - (idx - lo)) + sorted[hi] * (idx - lo);
}

function classifySeverity(pct: number): 'clean' | 'low' | 'warning' | 'critical' {
  if (pct <= 0) return 'clean';
  if (pct < 5) return 'low';
  if (pct < 15) return 'warning';
  return 'critical';
}

export function DataQualityHeatmap({
  rows,
  columns,
  maxColumns = 16,
  compact = false,
  onSelectColumn,
}: DataQualityHeatmapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [containerWidth, setContainerWidth] = useState(720);
  const [hoveredCell, setHoveredCell] = useState<{
    datum: HeatmapCellDatum;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 0) setContainerWidth(w);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { orderedColumns, cells, topProblemColumns } = useMemo(() => {
    const totalRows = rows.length;
    if (totalRows === 0 || columns.length === 0) {
      return {
        orderedColumns: [] as ColumnProfile[],
        cells: [] as HeatmapCellDatum[],
        topProblemColumns: [] as { column: string; score: number }[],
      };
    }

    // Identify exact duplicate row indices
    const seenRowKeys = new Set<string>();
    const dupRowIndices = new Set<number>();
    const colNames = columns.map((c) => c.name);
    for (let i = 0; i < totalRows; i++) {
      const r = rows[i];
      const key = colNames.map((c) => String(r?.[c] ?? '')).join('\u0001');
      if (seenRowKeys.has(key)) {
        dupRowIndices.add(i);
      } else {
        seenRowKeys.add(key);
      }
    }

    const perColStats = columns.map((col) => {
      let missingCount = 0;
      let dupCount = 0;
      const nonNullValues: string[] = [];
      const seenValues = new Set<string>();
      let duplicateValueCount = 0;
      const numericVals: number[] = [];

      for (let i = 0; i < totalRows; i++) {
        const raw = rows[i]?.[col.name];
        const isEmpty =
          raw === null ||
          raw === undefined ||
          (typeof raw === 'string' && raw.trim() === '');

        if (isEmpty) {
          missingCount++;
        } else {
          const str = String(raw).trim();
          nonNullValues.push(str);
          if (seenValues.has(str)) {
            duplicateValueCount++;
          } else {
            seenValues.add(str);
          }
          if (dupRowIndices.has(i)) {
            dupCount++;
          }
          if (col.role === 'measure') {
            const num = parseNumericValue(raw);
            if (num !== null) numericVals.push(num);
          }
        }
      }

      const missingPct = Number(((missingCount / totalRows) * 100).toFixed(1));

      // For identifiers, repeated non-null keys indicate duplicate IDs;
      // for other columns, flag exact duplicate-row participation or constant zero-variance columns
      let effectiveDupCount = dupCount;
      let dupDenom = totalRows;
      if (col.role === 'identifier' && nonNullValues.length > 0) {
        effectiveDupCount = Math.max(dupCount, duplicateValueCount);
        dupDenom = nonNullValues.length;
      } else if (seenValues.size === 1 && nonNullValues.length > 1) {
        effectiveDupCount = nonNullValues.length;
        dupDenom = totalRows;
      }
      const dupPct = Number(
        (dupDenom > 0 ? (effectiveDupCount / dupDenom) * 100 : 0).toFixed(1)
      );

      let outlierCount = 0;
      let outlierPct = 0;
      const outlierApplicable = col.role === 'measure' && numericVals.length >= 4;
      if (outlierApplicable) {
        const sorted = [...numericVals].sort((a, b) => a - b);
        const q1 = computeQuantile(sorted, 0.25);
        const q3 = computeQuantile(sorted, 0.75);
        const iqr = q3 - q1;
        const lower = q1 - 1.5 * iqr;
        const upper = q3 + 1.5 * iqr;
        if (iqr > 0) {
          for (const v of sorted) {
            if (v < lower || v > upper) outlierCount++;
          }
        }
        outlierPct = Number(((outlierCount / numericVals.length) * 100).toFixed(1));
      }

      const combinedScore = missingPct + dupPct + outlierPct;

      return {
        col,
        combinedScore,
        metrics: [
          {
            column: col.name,
            colRole: col.role,
            colType: col.type,
            metric: 'missing' as const,
            metricLabel: 'Missing Values',
            percent: missingPct,
            count: missingCount,
            totalEvaluated: totalRows,
            applicable: true,
            severity: classifySeverity(missingPct),
          },
          {
            column: col.name,
            colRole: col.role,
            colType: col.type,
            metric: 'duplicates' as const,
            metricLabel: 'Duplicates',
            percent: dupPct,
            count: effectiveDupCount,
            totalEvaluated: dupDenom,
            applicable: true,
            severity: classifySeverity(dupPct),
          },
          {
            column: col.name,
            colRole: col.role,
            colType: col.type,
            metric: 'outliers' as const,
            metricLabel: 'Outliers (IQR)',
            percent: outlierPct,
            count: outlierCount,
            totalEvaluated: outlierApplicable ? numericVals.length : totalRows,
            applicable: outlierApplicable,
            severity: outlierApplicable ? classifySeverity(outlierPct) : ('clean' as const),
          },
        ],
      };
    });

    // Sort problematic columns to the left so users spot issues immediately
    const sortedCols = [...perColStats]
      .sort((a, b) => b.combinedScore - a.combinedScore)
      .slice(0, maxColumns);

    return {
      orderedColumns: sortedCols.map((s) => s.col),
      cells: sortedCols.flatMap((s) => s.metrics),
      topProblemColumns: sortedCols
        .filter((s) => s.combinedScore > 0)
        .slice(0, 3)
        .map((s) => ({ column: s.col.name, score: Number(s.combinedScore.toFixed(1)) })),
    };
  }, [rows, columns, maxColumns]);

  // Render the D3 color-coded SVG grid
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || orderedColumns.length === 0) return;

    const margin = {
      top: 12,
      right: 16,
      bottom: compact ? 54 : 68,
      left: compact ? 106 : 124,
    };

    const minColWidth = compact ? 58 : 74;
    const svgWidth = Math.max(
      containerWidth,
      margin.left + margin.right + orderedColumns.length * minColWidth
    );
    const cellRowHeight = compact ? 40 : 48;
    const innerHeight = METRIC_ROWS.length * cellRowHeight;
    const svgHeight = margin.top + innerHeight + margin.bottom;
    const innerWidth = svgWidth - margin.left - margin.right;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();
    svg.attr('width', svgWidth).attr('height', svgHeight);

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const xScale = d3
      .scaleBand<string>()
      .domain(orderedColumns.map((c) => c.name))
      .range([0, innerWidth])
      .padding(0.08);

    const yScale = d3
      .scaleBand<string>()
      .domain(METRIC_ROWS.map((m) => m.label))
      .range([0, innerHeight])
      .padding(0.14);

    // D3 sequential color ramp from vibrant cobalt -> cyan -> amber -> crimson
    const colorScale = d3
      .scaleSequential<string>()
      .domain([0, 30])
      .interpolator(
        d3.interpolateRgbBasis(['#1D4ED8', '#0EA5E9', '#F59E0B', '#EF4444'])
      )
      .clamp(true);

    const getCellFill = (d: HeatmapCellDatum): string => {
      if (!d.applicable) return '#09183B';
      if (d.percent <= 0) return '#0D2758';
      return colorScale(d.percent);
    };

    // Draw Y-axis labels
    g.append('g')
      .selectAll('text')
      .data(METRIC_ROWS)
      .enter()
      .append('text')
      .attr('x', -12)
      .attr('y', (d) => (yScale(d.label) ?? 0) + yScale.bandwidth() / 2)
      .attr('dy', '0.35em')
      .attr('text-anchor', 'end')
      .attr('fill', 'rgba(255, 255, 255, 0.92)')
      .attr('font-size', compact ? '11px' : '12px')
      .attr('font-weight', '500')
      .text((d) => d.label);

    // Draw X-axis column headers rotated cleanly
    const xAxisGroup = g
      .append('g')
      .attr('transform', `translate(0,${innerHeight + 10})`);

    xAxisGroup
      .selectAll('text')
      .data(orderedColumns)
      .enter()
      .append('text')
      .attr('x', (d) => (xScale(d.name) ?? 0) + xScale.bandwidth() / 2)
      .attr('y', 6)
      .attr('text-anchor', 'end')
      .attr(
        'transform',
        (d) =>
          `rotate(-30, ${(xScale(d.name) ?? 0) + xScale.bandwidth() / 2}, 6)`
      )
      .attr('fill', 'rgba(255, 255, 255, 0.82)')
      .attr('font-size', '11px')
      .style('cursor', onSelectColumn ? 'pointer' : 'default')
      .text((d) => (d.name.length > 14 ? `${d.name.slice(0, 13)}…` : d.name))
      .on('click', (_event, d) => {
        onSelectColumn?.(d.name);
      });

    // Draw heatmap cells
    const cellGroups = g
      .selectAll('g.dq-cell')
      .data(cells)
      .enter()
      .append('g')
      .attr('class', 'dq-cell')
      .attr(
        'transform',
        (d) =>
          `translate(${xScale(d.column) ?? 0}, ${yScale(d.metricLabel) ?? 0})`
      )
      .style('cursor', 'pointer')
      .on('mouseenter', function (event, d) {
        d3.select(this)
          .select('rect')
          .attr('stroke', '#7DD3FC')
          .attr('stroke-width', 1.6);

        const containerRect = containerRef.current?.getBoundingClientRect();
        if (containerRect) {
          setHoveredCell({
            datum: d,
            x: event.clientX - containerRect.left,
            y: event.clientY - containerRect.top,
          });
        }
      })
      .on('mousemove', function (event, d) {
        const containerRect = containerRef.current?.getBoundingClientRect();
        if (containerRect) {
          setHoveredCell({
            datum: d,
            x: event.clientX - containerRect.left,
            y: event.clientY - containerRect.top,
          });
        }
      })
      .on('mouseleave', function (_event, d) {
        d3.select(this)
          .select('rect')
          .attr(
            'stroke',
            d.percent > 0 ? 'rgba(125, 211, 252, 0.35)' : 'rgba(56, 189, 248, 0.24)'
          )
          .attr('stroke-width', 1);
        setHoveredCell(null);
      })
      .on('click', (_event, d) => {
        onSelectColumn?.(d.column);
      });

    cellGroups
      .append('rect')
      .attr('width', xScale.bandwidth())
      .attr('height', yScale.bandwidth())
      .attr('rx', 6)
      .attr('ry', 6)
      .attr('fill', (d) => getCellFill(d))
      .attr('stroke', (d) =>
        d.percent > 0 ? 'rgba(125, 211, 252, 0.35)' : 'rgba(56, 189, 248, 0.24)'
      )
      .attr('stroke-width', 1);

    cellGroups
      .append('text')
      .attr('x', xScale.bandwidth() / 2)
      .attr('y', yScale.bandwidth() / 2)
      .attr('dy', '0.35em')
      .attr('text-anchor', 'middle')
      .attr('font-family', 'JetBrains Mono, monospace')
      .attr('font-size', compact ? '10px' : '11px')
      .attr('font-weight', (d) => (d.percent > 0 ? '600' : '500'))
      .attr('fill', (d) => {
        if (!d.applicable) return 'rgba(255, 255, 255, 0.55)';
        if (d.percent <= 0) return 'rgba(255, 255, 255, 0.88)';
        return '#FFFFFF';
      })
      .style('pointer-events', 'none')
      .text((d) => (!d.applicable ? 'N/A' : `${d.percent.toFixed(1)}%`));
  }, [orderedColumns, cells, containerWidth, compact, onSelectColumn]);

  if (rows.length === 0 || columns.length === 0) {
    return (
      <div className="h-full flex items-center justify-center text-xs text-white/75 py-8">
        No records available to profile data quality.
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full gap-2.5">
      {/* Top Legend & Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-white/80 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {topProblemColumns.length === 0 ? (
            <span className="text-emerald-300 font-medium">
              All profiled columns are clean (0% missing, duplicates, or outliers)
            </span>
          ) : (
            <span className="truncate">
              Most affected:{' '}
              <span className="text-amber-300 font-medium">
                {topProblemColumns.map((p) => `${p.column} (${p.score}%)`).join(', ')}
              </span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 text-white/80">
          <span>0%</span>
          <div className="flex items-center gap-0.5" aria-hidden="true">
            <span className="w-4 h-2.5 rounded-xs bg-[#0D2758] border border-sky-400/30" />
            <span className="w-4 h-2.5 rounded-xs bg-[#1D4ED8]" />
            <span className="w-4 h-2.5 rounded-xs bg-[#F59E0B]" />
            <span className="w-4 h-2.5 rounded-xs bg-[#EF4444]" />
          </div>
          <span>30%+</span>
        </div>
      </div>

      {/* Scrollable D3 SVG Container */}
      <div
        ref={containerRef}
        className="relative flex-1 min-h-0 overflow-x-auto overflow-y-hidden rounded-lg bg-[#061233]/80 border border-sky-400/20 p-2"
      >
        <svg ref={svgRef} className="block" />

        {hoveredCell && (
          <div
            className="pointer-events-none absolute z-30 w-56 rounded-lg bg-[#071436]/95 border border-sky-400/45 px-3 py-2 shadow-2xl backdrop-blur-md text-xs"
            style={{
              left: Math.min(Math.max(8, hoveredCell.x + 12), Math.max(8, containerWidth - 236)),
              top: Math.max(8, hoveredCell.y - 76),
            }}
          >
            <div className="font-semibold text-white truncate">
              {hoveredCell.datum.column}
            </div>
            <div className="text-[11px] text-white/70 capitalize mb-1.5">
              {hoveredCell.datum.colType} · {hoveredCell.datum.colRole}
            </div>
            <div className="flex items-center justify-between border-t border-sky-400/20 pt-1.5">
              <span className="text-white/90">{hoveredCell.datum.metricLabel}</span>
              <span className="font-mono-num font-semibold text-white">
                {hoveredCell.datum.applicable
                  ? `${hoveredCell.datum.percent.toFixed(1)}%`
                  : 'N/A'}
              </span>
            </div>
            {hoveredCell.datum.applicable && (
              <div className="flex items-center justify-between text-[11px] text-white/75 mt-0.5 font-mono-num">
                <span>Affected rows</span>
                <span>
                  {hoveredCell.datum.count.toLocaleString()} /{' '}
                  {hoveredCell.datum.totalEvaluated.toLocaleString()}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
