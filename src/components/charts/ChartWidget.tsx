import {
  ArrowDownRight,
  ArrowUpDown,
  ArrowUpRight,
  Check,
  GripVertical,
  Maximize2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { ColumnProfile, DataRow, WidgetConfig } from '../../types/analytics';
import {
  computeCategoricalChartData,
  computeScatterChartData,
  computeTimeSeriesChartData,
  computeWidgetKpi,
} from '../../utils/chartDataProcessor';
import { COLOR_PALETTES, formatNumber, truncateLabel } from '../../utils/formatters';
import { RowRecordModal } from '../dashboard/RowRecordModal';
import { DataQualityHeatmap } from './DataQualityHeatmap';

interface ChartWidgetProps {
  widget: WidgetConfig;
  datasetName?: string;
  filteredRows: DataRow[];
  allSampleRows?: DataRow[];
  totalDatasetRows: number;
  totalSampleRows: number;
  columns: ColumnProfile[];
  isFiltered: boolean;
  isEditable: boolean;
  timeGranularity?: 'auto' | 'day' | 'month' | 'year';
  activeCategoricalFilters?: Record<string, string[]>;
  onCrossFilter?: (column: string, value: string) => void;
  onUpdateCell?: (rowIndex: number, column: string, value: string) => void;
  onSaveRow?: (rowIndex: number, updatedValues: Record<string, string>) => void;
  onAddRow?: (newRow: DataRow) => void;
  onDeleteRow?: (rowIndex: number) => void;
  onExpand?: (widget: WidgetConfig) => void;
  onEdit?: (widget: WidgetConfig) => void;
  onRemove?: (widgetId: string) => void;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    payload?: Record<string, unknown>;
  }>;
  label?: string;
  valueFormat?: 'number' | 'currency' | 'percent' | 'compact';
}

function DarkTooltip({ active, payload, label, valueFormat = 'compact' }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="rounded-lg bg-[#081024]/95 border border-blue-400/30 px-3 py-2 shadow-2xl backdrop-blur-md text-xs z-50">
      {label !== undefined && label !== '' && (
        <div className="font-medium text-white mb-1.5 border-b border-blue-400/15 pb-1">
          {label}
        </div>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-white/80">
              <span
                className="w-2 h-2 rounded-xs shrink-0"
                style={{ backgroundColor: entry.color || '#3B82F6' }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-mono-num font-semibold text-white">
              {typeof entry.value === 'number'
                ? formatNumber(entry.value, valueFormat)
                : String(entry.value ?? '')}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export const ChartWidget = memo(function ChartWidget({
  widget,
  datasetName,
  filteredRows,
  allSampleRows,
  totalDatasetRows,
  totalSampleRows,
  columns,
  isFiltered,
  isEditable,
  timeGranularity = 'auto',
  activeCategoricalFilters,
  onCrossFilter,
  onUpdateCell,
  onSaveRow,
  onAddRow,
  onDeleteRow,
  onExpand,
  onEdit,
  onRemove,
}: ChartWidgetProps) {
  const palette = COLOR_PALETTES[widget.palette] ?? COLOR_PALETTES.cobalt;
  const yColProfile = columns.find((c) => c.name === widget.yAxis);
  const secondaryColProfile = columns.find((c) => c.name === widget.secondaryMetric);
  const valueFormat: 'number' | 'currency' | 'percent' | 'compact' =
    widget.kpiFormat ??
    (yColProfile?.isCurrency
      ? 'currency'
      : yColProfile?.isPercentage
        ? 'percent'
        : 'compact');
  const secondaryValueFormat: 'number' | 'currency' | 'percent' | 'compact' =
    secondaryColProfile?.isCurrency
      ? 'currency'
      : secondaryColProfile?.isPercentage
        ? 'percent'
        : 'compact';

  // Table local search, sort, row modal & add-row state
  const [tableSearch, setTableSearch] = useState('');
  const [sortConfig, setSortConfig] = useState<{ col: string; dir: 'asc' | 'desc' } | null>(null);
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null);
  const [addingInlineRow, setAddingInlineRow] = useState(false);
  const [draftRow, setDraftRow] = useState<Record<string, string>>({});

  const kpiResult = useMemo(() => {
    if (widget.type !== 'kpi') return null;
    return computeWidgetKpi(
      widget,
      filteredRows,
      totalDatasetRows,
      totalSampleRows,
      columns,
      isFiltered
    );
  }, [widget, filteredRows, totalDatasetRows, totalSampleRows, columns, isFiltered]);

  const seriesData = useMemo(() => {
    if (
      widget.type === 'kpi' ||
      widget.type === 'scatter' ||
      widget.type === 'table' ||
      widget.type === 'quality_heatmap'
    ) {
      return [];
    }
    if (widget.type === 'line' || widget.type === 'area') {
      return computeTimeSeriesChartData(widget, filteredRows, columns, timeGranularity);
    }
    return computeCategoricalChartData(widget, filteredRows);
  }, [widget, filteredRows, columns, timeGranularity]);

  const totalPieSum = useMemo(() => {
    if (widget.type !== 'pie' && widget.type !== 'donut') return 0;
    return seriesData.reduce((acc, d) => acc + d.value, 0);
  }, [widget.type, seriesData]);

  const scatterData = useMemo(() => {
    if (widget.type !== 'scatter') return [];
    const labelCol = columns.find((c) => c.role === 'dimension')?.name;
    return computeScatterChartData(widget, filteredRows, labelCol);
  }, [widget, filteredRows, columns]);

  const tableColumns = useMemo(() => {
    if (widget.type !== 'table') return [];
    return columns.slice(0, 10).map((c) => c.name);
  }, [widget.type, columns]);

  const tableRows = useMemo(() => {
    if (widget.type !== 'table') return [];
    let rows = filteredRows;
    const q = tableSearch.trim().toLowerCase();
    if (q) {
      rows = rows.filter((r) =>
        tableColumns.some((c) => String(r?.[c] ?? '').toLowerCase().includes(q))
      );
    }
    if (sortConfig) {
      const { col, dir } = sortConfig;
      rows = [...rows].sort((a, b) => {
        const av = a?.[col];
        const bv = b?.[col];
        const an = Number(String(av ?? '').replace(/[^0-9.-]/g, ''));
        const bn = Number(String(bv ?? '').replace(/[^0-9.-]/g, ''));
        if (!Number.isNaN(an) && !Number.isNaN(bn) && av !== '' && bv !== '') {
          return dir === 'asc' ? an - bn : bn - an;
        }
        return dir === 'asc'
          ? String(av ?? '').localeCompare(String(bv ?? ''))
          : String(bv ?? '').localeCompare(String(av ?? ''));
      });
    }
    return rows.slice(0, widget.limit ?? 50);
  }, [widget.type, widget.limit, filteredRows, tableSearch, tableColumns, sortConfig]);

  const selectedCrossValues = widget.xAxis
    ? activeCategoricalFilters?.[widget.xAxis] ?? []
    : [];

  const handleBarOrSliceClick = (entryName: string | undefined) => {
    if (!onCrossFilter || !widget.xAxis || !entryName) return;
    onCrossFilter(widget.xAxis, entryName);
  };

  // --- KPI Card Rendering ---
  if (widget.type === 'kpi' && kpiResult) {
    const hasSpark = kpiResult.sparkline.length >= 3;
    const delta = kpiResult.trendDeltaPct;

    return (
      <div className="dv-glass h-full w-full rounded-xl p-4 flex flex-col justify-between overflow-hidden group relative">
        <div className="flex items-start justify-between gap-2 relative z-10">
          <div className="min-w-0 flex items-center gap-1.5">
            {isEditable && (
              <span
                className="drag-handle cursor-grab active:cursor-grabbing text-white/55 hover:text-white shrink-0"
                title="Drag to reorder"
              >
                <GripVertical className="w-3.5 h-3.5" />
              </span>
            )}
            <span className="text-xs font-medium text-white/75 truncate">
              {widget.title}
            </span>
          </div>
          {isEditable && (
            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
              {onEdit && (
                <button
                  type="button"
                  onClick={() => onEdit(widget)}
                  aria-label={`Edit ${widget.title}`}
                  className="p-1 rounded hover:bg-blue-500/20 text-white/75 hover:text-white cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              )}
              {onRemove && (
                <button
                  type="button"
                  onClick={() => onRemove(widget.id)}
                  aria-label={`Remove ${widget.title}`}
                  className="p-1 rounded hover:bg-rose-500/20 text-white/75 hover:text-rose-300 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex items-end justify-between gap-3 my-1 relative z-10">
          <div className="min-w-0">
            <div
              className="font-mono-num text-2xl sm:text-[28px] font-bold tracking-tight text-white truncate"
              style={{ textShadow: `0 0 24px ${palette.glow}` }}
            >
              {formatNumber(kpiResult.value, kpiResult.format)}
            </div>
          </div>

          {hasSpark && (
            <div className="w-20 h-9 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={kpiResult.sparkline} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
                  <defs>
                    <linearGradient id={`spark-${widget.id}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={palette.primary} stopOpacity={0.45} />
                      <stop offset="95%" stopColor={palette.primary} stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke={palette.primary}
                    strokeWidth={1.75}
                    fill={`url(#spark-${widget.id})`}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 text-xs text-white/75 relative z-10">
          <span className="truncate">
            {widget.subtitle || `${kpiResult.rowCount.toLocaleString()} matching rows`}
          </span>
          {delta !== null ? (
            <span
              className={`inline-flex items-center gap-0.5 font-mono-num font-semibold shrink-0 ${
                delta >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {delta >= 0 ? (
                <ArrowUpRight className="w-3.5 h-3.5" />
              ) : (
                <ArrowDownRight className="w-3.5 h-3.5" />
              )}
              <span>{delta >= 0 ? `+${delta}%` : `${delta}%`}</span>
            </span>
          ) : (
            <span
              className="h-1 w-7 rounded-full shrink-0"
              style={{ backgroundColor: palette.primary }}
              aria-hidden="true"
            />
          )}
        </div>
      </div>
    );
  }

  // --- Standard Chart / Table Card ---
  return (
    <div className="dv-glass h-full w-full rounded-xl flex flex-col overflow-hidden group">
      {/* Header */}
      <div className="px-4 pt-3.5 pb-2.5 flex items-start justify-between gap-2 border-b border-blue-400/10 shrink-0">
        <div className="flex items-start gap-2 min-w-0">
          {isEditable && (
            <span
              className="drag-handle mt-0.5 cursor-grab active:cursor-grabbing text-white/55 hover:text-white shrink-0"
              title="Drag to move"
            >
              <GripVertical className="w-4 h-4" />
            </span>
          )}
          <div className="min-w-0">
            <h3 className="font-display text-sm font-semibold text-white truncate">
              {widget.title}
            </h3>
            {widget.subtitle && (
              <p className="text-xs text-white/75 truncate mt-0.5">{widget.subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
          {onExpand && widget.type !== 'table' && (
            <button
              type="button"
              onClick={() => onExpand(widget)}
              aria-label={`Expand ${widget.title}`}
              className="p-1.5 rounded-md hover:bg-blue-500/20 text-white/75 hover:text-white transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
          {isEditable && onEdit && (
            <button
              type="button"
              onClick={() => onEdit(widget)}
              aria-label={`Configure ${widget.title}`}
              className="p-1.5 rounded-md hover:bg-blue-500/20 text-white/75 hover:text-white transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}
          {isEditable && onRemove && (
            <button
              type="button"
              onClick={() => onRemove(widget.id)}
              aria-label={`Remove ${widget.title}`}
              className="p-1.5 rounded-md hover:bg-rose-500/20 text-white/75 hover:text-rose-300 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Body with guaranteed absolute inner box so Recharts ResponsiveContainer never collapses */}
      <div
        className="relative flex-1 min-h-0"
        data-widget-capture={widget.id}
      >
        <div className="absolute inset-3">
          {filteredRows.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4">
              <p className="text-sm font-medium text-white/90">No matching records</p>
              <p className="text-xs text-white/65 mt-1">
                Adjust or clear active dashboard filters to view data.
              </p>
            </div>
          ) : widget.type === 'quality_heatmap' ? (
            <DataQualityHeatmap
              rows={filteredRows}
              columns={columns}
              maxColumns={widget.limit ?? 16}
              compact
            />
          ) : widget.type === 'table' ? (
            <div className="h-full flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 shrink-0 flex-wrap">
                <div className="flex items-center gap-2">
                  <div className="relative w-56 max-w-full">
                    <Search className="w-3.5 h-3.5 text-white/65 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={tableSearch}
                      onChange={(e) => setTableSearch(e.target.value)}
                      placeholder="Filter rows..."
                      className="w-full pl-8 pr-2.5 py-1 text-xs rounded-md bg-[#081024] border border-blue-400/20 text-white placeholder:text-white/45 focus:outline-none focus:border-blue-400/50"
                    />
                  </div>
                  {onAddRow && (
                    <button
                      type="button"
                      onClick={() => {
                        const defaults: Record<string, string> = {};
                        const today = new Date().toISOString().split('T')[0];
                        for (const col of columns) {
                          if (col.role === 'date') defaults[col.name] = today;
                          else if (col.role === 'identifier') defaults[col.name] = `NEW-${Math.floor(1000 + Math.random() * 9000)}`;
                          else defaults[col.name] = col.sampleValues[0] ?? '';
                        }
                        setDraftRow(defaults);
                        setAddingInlineRow((v) => !v);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-600/25 hover:bg-blue-600/40 border border-blue-400/35 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Record</span>
                    </button>
                  )}
                </div>
                <span className="text-[11px] text-white/75 font-mono-num shrink-0">
                  {onSaveRow || onUpdateCell ? 'Click any row to edit & re-analyze · ' : ''}
                  {tableRows.length} rows shown
                </span>
              </div>

              {addingInlineRow && onAddRow && (
                <div className="rounded-lg bg-[#091229] border border-blue-400/35 p-2.5 space-y-2 shrink-0">
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {tableColumns.map((col) => (
                      <div key={col} className="min-w-[110px] shrink-0">
                        <label className="block text-[10px] text-white/75 mb-0.5 truncate">
                          {col}
                        </label>
                        <input
                          type="text"
                          value={draftRow[col] ?? ''}
                          onChange={(e) =>
                            setDraftRow((prev) => ({ ...prev, [col]: e.target.value }))
                          }
                          className="w-full px-2 py-1 rounded bg-[#060B18] border border-blue-400/25 text-xs text-white focus:outline-none focus:border-blue-400"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setAddingInlineRow(false)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] text-white/75 hover:text-white cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      <span>Cancel</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onAddRow(draftRow);
                        setAddingInlineRow(false);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      <span>Insert & Update</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="flex-1 min-h-0 overflow-auto rounded-lg border border-blue-400/14">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-[#0A1328] border-b border-blue-400/18 z-10">
                    <tr>
                      {tableColumns.map((col) => (
                        <th
                          key={col}
                          onClick={() =>
                            setSortConfig((prev) =>
                              prev?.col === col
                                ? { col, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
                                : { col, dir: 'desc' }
                            )
                          }
                          className="px-3 py-2 font-medium text-white/85 whitespace-nowrap cursor-pointer hover:text-white select-none"
                        >
                          <span className="inline-flex items-center gap-1">
                            <span>{col}</span>
                            <ArrowUpDown className="w-3 h-3 opacity-50" />
                          </span>
                        </th>
                      ))}
                      {onDeleteRow && (
                        <th className="px-2 py-2 text-right font-medium text-white/75 w-10" />
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-400/10">
                    {tableRows.map((row, rIdx) => {
                      const sourceList = allSampleRows ?? filteredRows;
                      const actualIdx = sourceList.indexOf(row);
                      const canEditRow = Boolean((onSaveRow || onUpdateCell) && actualIdx >= 0);
                      return (
                        <tr
                          key={rIdx}
                          onClick={() => {
                            if (canEditRow) {
                              setSelectedRowIndex(actualIdx);
                            }
                          }}
                          title={canEditRow ? 'Click row to edit record & re-analyze' : undefined}
                          className={`transition-colors group/row ${
                            canEditRow
                              ? 'hover:bg-blue-500/12 cursor-pointer'
                              : 'hover:bg-blue-500/8'
                          }`}
                        >
                          {tableColumns.map((col) => {
                            const val = row?.[col];
                            const strVal = val === null || val === undefined ? '' : String(val);
                            const profile = columns.find((c) => c.name === col);
                            const isNum = profile?.role === 'measure';

                            return (
                              <td
                                key={col}
                                className="px-2 py-1.5 whitespace-nowrap max-w-[200px]"
                              >
                                <div
                                  className={`px-1 truncate ${
                                    isNum
                                      ? 'font-mono-num text-white text-right'
                                      : 'text-white/85'
                                  }`}
                                >
                                  {strVal === '' ? '—' : strVal}
                                </div>
                              </td>
                            );
                          })}
                          {onDeleteRow && (
                            <td className="px-2 py-1.5 text-right">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (actualIdx >= 0) onDeleteRow(actualIdx);
                                }}
                                aria-label="Delete record"
                                className="p-1 rounded text-white/60 hover:text-rose-300 hover:bg-rose-500/15 opacity-0 group-hover/row:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : widget.type === 'scatter' ? (
            scatterData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-white/65">
                Select two numeric columns to plot correlation points.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 8, right: 16, bottom: 8, left: 4 }}>
                  {widget.showGrid !== false && (
                    <CartesianGrid stroke="rgba(56, 189, 248, 0.14)" strokeDasharray="3 3" />
                  )}
                  <XAxis
                    type="number"
                    dataKey="x"
                    name={widget.xAxis || 'X'}
                    tick={{ fill: 'rgba(255, 255, 255, 0.82)', fontSize: 11 }}
                    axisLine={{ stroke: 'rgba(56, 189, 248, 0.28)' }}
                    tickLine={false}
                    tickFormatter={(v) => formatNumber(Number(v), 'compact')}
                  />
                  <YAxis
                    type="number"
                    dataKey="y"
                    name={widget.yAxis || 'Y'}
                    tick={{ fill: 'rgba(255, 255, 255, 0.82)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => formatNumber(Number(v), valueFormat)}
                  />
                  <ZAxis range={[38, 38]} />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3', stroke: 'rgba(96,165,250,0.4)' }}
                    content={<DarkTooltip valueFormat={valueFormat} />}
                  />
                  <Scatter
                    name={`${widget.xAxis} vs ${widget.yAxis}`}
                    data={scatterData}
                    fill={palette.primary}
                    fillOpacity={0.75}
                  />
                </ScatterChart>
              </ResponsiveContainer>
            )
          ) : widget.type === 'pie' || widget.type === 'donut' ? (
            <div className="relative w-full h-full">
              {widget.type === 'donut' && totalPieSum > 0 && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-6">
                  <span className="text-[11px] text-white/75">Total</span>
                  <span className="font-mono-num text-base font-bold text-white">
                    {formatNumber(totalPieSum, valueFormat)}
                  </span>
                </div>
              )}
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={seriesData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="47%"
                    innerRadius={widget.type === 'donut' ? '56%' : '0%'}
                    outerRadius="80%"
                    paddingAngle={2}
                    stroke="rgba(6, 11, 24, 0.9)"
                    strokeWidth={2}
                    onClick={(_entry, idx) => handleBarOrSliceClick(seriesData[idx]?.rawName)}
                    className={onCrossFilter ? 'cursor-pointer' : undefined}
                  >
                    {seriesData.map((item, index) => {
                      const dimmed =
                        selectedCrossValues.length > 0 &&
                        !selectedCrossValues.includes(item.rawName);
                      return (
                        <Cell
                          key={`cell-${index}`}
                          fill={palette.series[index % palette.series.length]}
                          fillOpacity={dimmed ? 0.25 : 0.95}
                        />
                      );
                    })}
                  </Pie>
                  <Tooltip content={<DarkTooltip valueFormat={valueFormat} />} />
                  {widget.showLegend !== false && (
                    <Legend
                      verticalAlign="bottom"
                      height={30}
                      formatter={(value) => (
                        <span className="text-xs text-white/85">
                          {truncateLabel(String(value), 16)}
                        </span>
                      )}
                    />
                  )}
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : widget.type === 'line' ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={seriesData} margin={{ top: 10, right: 16, bottom: 6, left: 4 }}>
                {widget.showGrid !== false && (
                  <CartesianGrid stroke="rgba(56, 189, 248, 0.14)" strokeDasharray="3 3" />
                )}
                <XAxis
                  dataKey="name"
                  tick={{ fill: 'rgba(255, 255, 255, 0.82)', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(56, 189, 248, 0.28)' }}
                  tickLine={false}
                  tickFormatter={(v) => truncateLabel(String(v), 12)}
                />
                <YAxis
                  tick={{ fill: 'rgba(255, 255, 255, 0.82)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => formatNumber(Number(v), valueFormat)}
                />
                <Tooltip content={<DarkTooltip valueFormat={valueFormat} />} />
                {widget.showLegend && (
                  <Legend
                    formatter={(v) => <span className="text-xs text-white/85">{v}</span>}
                  />
                )}
                <Line
                  type="monotone"
                  dataKey="value"
                  name={widget.yAxis || 'Count'}
                  stroke={palette.primary}
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: palette.primary, strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: palette.secondary }}
                />
                {widget.secondaryMetric && (
                  <Line
                    type="monotone"
                    dataKey="secondary"
                    name={widget.secondaryMetric}
                    stroke={palette.series[1] || '#38BDF8'}
                    strokeWidth={2}
                    dot={false}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          ) : widget.type === 'area' ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={seriesData} margin={{ top: 10, right: 16, bottom: 6, left: 4 }}>
                <defs>
                  <linearGradient id={`grad-${widget.id}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={palette.primary} stopOpacity={0.44} />
                    <stop offset="95%" stopColor={palette.primary} stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id={`grad-sec-${widget.id}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={palette.series[1]} stopOpacity={0.32} />
                    <stop offset="95%" stopColor={palette.series[1]} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                {widget.showGrid !== false && (
                  <CartesianGrid stroke="rgba(56, 189, 248, 0.14)" strokeDasharray="3 3" />
                )}
                <XAxis
                  dataKey="name"
                  tick={{ fill: 'rgba(255, 255, 255, 0.82)', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(56, 189, 248, 0.28)' }}
                  tickLine={false}
                  tickFormatter={(v) => truncateLabel(String(v), 12)}
                />
                <YAxis
                  tick={{ fill: 'rgba(255, 255, 255, 0.82)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => formatNumber(Number(v), valueFormat)}
                />
                <Tooltip content={<DarkTooltip valueFormat={valueFormat} />} />
                {widget.showLegend && (
                  <Legend
                    formatter={(v) => <span className="text-xs text-white/85">{v}</span>}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="value"
                  name={widget.yAxis || 'Count'}
                  stroke={palette.primary}
                  strokeWidth={2.4}
                  fill={`url(#grad-${widget.id})`}
                />
                {widget.secondaryMetric && (
                  <Area
                    type="monotone"
                    dataKey="secondary"
                    name={widget.secondaryMetric}
                    stroke={palette.series[1]}
                    strokeWidth={1.8}
                    fill={`url(#grad-sec-${widget.id})`}
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          ) : widget.type === 'horizontal_bar' ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={seriesData}
                layout="vertical"
                margin={{ top: 6, right: 20, bottom: 6, left: 10 }}
              >
                {widget.showGrid !== false && (
                  <CartesianGrid
                    stroke="rgba(56, 189, 248, 0.14)"
                    strokeDasharray="3 3"
                    horizontal={false}
                  />
                )}
                <XAxis
                  type="number"
                  tick={{ fill: 'rgba(255, 255, 255, 0.82)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => formatNumber(Number(v), valueFormat)}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={118}
                  tick={{ fill: 'rgba(255, 255, 255, 0.92)', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(56, 189, 248, 0.28)' }}
                  tickLine={false}
                  tickFormatter={(v) => truncateLabel(String(v), 17)}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(59, 130, 246, 0.08)' }}
                  content={<DarkTooltip valueFormat={valueFormat} />}
                />
                <Bar
                  dataKey="value"
                  name={widget.yAxis || 'Count'}
                  radius={[0, 5, 5, 0]}
                  barSize={20}
                  onClick={(_entry, idx) => handleBarOrSliceClick(seriesData[idx]?.rawName)}
                  className={onCrossFilter ? 'cursor-pointer' : undefined}
                >
                  {seriesData.map((item, idx) => {
                    const dimmed =
                      selectedCrossValues.length > 0 &&
                      !selectedCrossValues.includes(item.rawName);
                    return (
                      <Cell
                        key={`hbar-${idx}`}
                        fill={palette.series[idx % palette.series.length]}
                        fillOpacity={dimmed ? 0.25 : 0.92}
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            /* Vertical Bar or Stacked Bar */
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={seriesData} margin={{ top: 10, right: widget.secondaryMetric ? 48 : 16, bottom: 8, left: 4 }}>
                {widget.showGrid !== false && (
                  <CartesianGrid
                    stroke="rgba(56, 189, 248, 0.14)"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                )}
                <XAxis
                  dataKey="name"
                  tick={{ fill: 'rgba(255, 255, 255, 0.82)', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(56, 189, 248, 0.28)' }}
                  tickLine={false}
                  tickFormatter={(v) => truncateLabel(String(v), 14)}
                />
                <YAxis
                  yAxisId="primary"
                  tick={{ fill: 'rgba(255, 255, 255, 0.82)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => formatNumber(Number(v), valueFormat)}
                />
                {widget.type === 'stacked_bar' && widget.secondaryMetric && (
                  <YAxis
                    yAxisId="secondary"
                    orientation="right"
                    tick={{ fill: palette.series[1] || '#0EA5E9', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => formatNumber(Number(v), secondaryValueFormat)}
                  />
                )}
                <Tooltip
                  cursor={{ fill: 'rgba(59, 130, 246, 0.08)' }}
                  content={<DarkTooltip valueFormat={valueFormat} />}
                />
                {(widget.showLegend || widget.type === 'stacked_bar') && (
                  <Legend
                    formatter={(v) => <span className="text-xs text-white/85">{v}</span>}
                  />
                )}
                <Bar
                  yAxisId="primary"
                  dataKey="value"
                  name={widget.yAxis || 'Count'}
                  fill={palette.primary}
                  radius={[5, 5, 0, 0]}
                  onClick={(_entry, idx) => handleBarOrSliceClick(seriesData[idx]?.rawName)}
                  className={onCrossFilter ? 'cursor-pointer' : undefined}
                >
                  {seriesData.map((item, idx) => {
                    const dimmed =
                      selectedCrossValues.length > 0 &&
                      !selectedCrossValues.includes(item.rawName);
                    return (
                      <Cell
                        key={`vbar-${idx}`}
                        fill={palette.primary}
                        fillOpacity={dimmed ? 0.25 : 0.92}
                      />
                    );
                  })}
                </Bar>
                {widget.type === 'stacked_bar' && widget.secondaryMetric && (
                  <Bar
                    yAxisId="secondary"
                    dataKey="secondary"
                    name={widget.secondaryMetric}
                    fill={palette.series[1] || '#0EA5E9'}
                    radius={[5, 5, 0, 0]}
                    onClick={(_entry, idx) => handleBarOrSliceClick(seriesData[idx]?.rawName)}
                    className={onCrossFilter ? 'cursor-pointer' : undefined}
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {widget.type === 'table' &&
        selectedRowIndex !== null &&
        (allSampleRows ?? filteredRows)[selectedRowIndex] && (
          <RowRecordModal
            datasetName={datasetName}
            rowIndex={selectedRowIndex}
            row={(allSampleRows ?? filteredRows)[selectedRowIndex]}
            totalEditableRows={(allSampleRows ?? filteredRows).length}
            columns={columns}
            onSaveRow={(rIdx, updatedValues) => {
              if (onSaveRow) {
                onSaveRow(rIdx, updatedValues);
              } else if (onUpdateCell) {
                Object.entries(updatedValues).forEach(([col, val]) => {
                  onUpdateCell(rIdx, col, val);
                });
              }
            }}
            onDeleteRow={onDeleteRow}
            onNavigateRow={(nextIdx) => setSelectedRowIndex(nextIdx)}
            onClose={() => setSelectedRowIndex(null)}
          />
        )}
    </div>
  );
});
