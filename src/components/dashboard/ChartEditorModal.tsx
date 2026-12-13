import { X } from 'lucide-react';
import { useState } from 'react';
import {
  AggregationType,
  AnalysisResult,
  ChartType,
  ColorPaletteId,
  DataRow,
  WidgetConfig,
} from '../../types/analytics';
import { COLOR_PALETTES } from '../../utils/formatters';
import { getAppThemeHueRotation, useAppTheme } from '../theme/AppThemeContext';
import { ChartWidget } from '../charts/ChartWidget';

interface ChartEditorModalProps {
  initialWidget: WidgetConfig;
  isNew: boolean;
  analysis: AnalysisResult;
  filteredRows: DataRow[];
  totalDatasetRows: number;
  totalSampleRows: number;
  onSave: (widget: WidgetConfig) => void;
  onClose: () => void;
}

const CHART_TYPES: { id: ChartType; label: string }[] = [
  { id: 'kpi', label: 'KPI Card' },
  { id: 'bar', label: 'Bar Chart' },
  { id: 'horizontal_bar', label: 'Horizontal Bar' },
  { id: 'stacked_bar', label: 'Stacked Bar' },
  { id: 'line', label: 'Line Chart' },
  { id: 'area', label: 'Area Chart' },
  { id: 'donut', label: 'Donut Chart' },
  { id: 'pie', label: 'Pie Chart' },
  { id: 'scatter', label: 'Scatter Plot' },
  { id: 'quality_heatmap', label: 'Data Quality Heatmap' },
  { id: 'table', label: 'Data Table' },
];

const AGGREGATIONS: { id: AggregationType; label: string }[] = [
  { id: 'sum', label: 'Sum' },
  { id: 'avg', label: 'Average' },
  { id: 'count', label: 'Count' },
  { id: 'min', label: 'Minimum' },
  { id: 'max', label: 'Maximum' },
];

export function ChartEditorModal({
  initialWidget,
  isNew,
  analysis,
  filteredRows,
  totalDatasetRows,
  totalSampleRows,
  onSave,
  onClose,
}: ChartEditorModalProps) {
  const [draft, setDraft] = useState<WidgetConfig>({ ...initialWidget });
  const { theme: appTheme } = useAppTheme();
  const inverseHue = getAppThemeHueRotation(appTheme);

  const allColumns = analysis.columns.map((c) => c.name);
  const measureColumns = analysis.measures;
  const dimensionAndDateColumns = [...analysis.dateColumns, ...analysis.dimensions, ...analysis.flags];

  const handleTypeChange = (type: ChartType) => {
    const next: WidgetConfig = { ...draft, type };
    if (type === 'scatter') {
      next.xAxis = measureColumns.includes(draft.xAxis || '')
        ? draft.xAxis
        : measureColumns[0];
      next.yAxis = measureColumns.includes(draft.yAxis || '')
        ? draft.yAxis
        : measureColumns[1] ?? measureColumns[0];
    } else if (type === 'line' || type === 'area') {
      next.xAxis = draft.xAxis || analysis.dateColumns[0] || dimensionAndDateColumns[0];
      next.yAxis = draft.yAxis || measureColumns[0];
    } else if (type !== 'kpi' && type !== 'table' && type !== 'quality_heatmap') {
      next.xAxis = draft.xAxis || dimensionAndDateColumns[0] || allColumns[0];
    }
    setDraft(next);
  };

  const showXAxis =
    draft.type !== 'kpi' && draft.type !== 'table' && draft.type !== 'quality_heatmap';
  const showYAxis = draft.type !== 'table' && draft.type !== 'quality_heatmap';
  const showSecondary =
    draft.type === 'stacked_bar' || draft.type === 'line' || draft.type === 'area';
  const showAggregation =
    draft.type !== 'scatter' && draft.type !== 'table' && draft.type !== 'quality_heatmap';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="chart-editor-title"
        className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-[#091124] border border-blue-400/25 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 flex items-center justify-between border-b border-blue-400/15 shrink-0">
          <div>
            <h2 id="chart-editor-title" className="font-display text-lg font-semibold text-white">
              {isNew ? 'Add New Widget' : 'Configure Widget'}
            </h2>
            <p className="text-xs text-white/75 mt-0.5">
              Customize chart type, axes, aggregation, and color palette
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-white/75 hover:text-white hover:bg-blue-500/15 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Form Controls */}
          <div className="lg:col-span-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-white/85 mb-1.5">
                Widget Title
              </label>
              <input
                type="text"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#0D1730] border border-blue-400/20 text-sm text-white focus:outline-none focus:border-blue-400/60"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-white/85 mb-1.5">
                Subtitle (optional)
              </label>
              <input
                type="text"
                value={draft.subtitle ?? ''}
                onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
                placeholder="Brief context note..."
                className="w-full px-3 py-2 rounded-lg bg-[#0D1730] border border-blue-400/20 text-sm text-white placeholder:text-white/45 focus:outline-none focus:border-blue-400/60"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-white/85 mb-1.5">
                Visualization Type
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {CHART_TYPES.map((ct) => (
                  <button
                    key={ct.id}
                    type="button"
                    onClick={() => handleTypeChange(ct.id)}
                    className={`px-2.5 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                      draft.type === ct.id
                        ? 'bg-blue-600/25 border-blue-400/60 text-white'
                        : 'bg-[#0D1730] border-blue-400/15 text-white/75 hover:text-white hover:border-blue-400/35'
                    }`}
                  >
                    {ct.label}
                  </button>
                ))}
              </div>
            </div>

            {showXAxis && (
              <div>
                <label className="block text-xs font-medium text-white/85 mb-1.5">
                  {draft.type === 'scatter' ? 'X-Axis Measure' : 'X-Axis / Category'}
                </label>
                <select
                  value={draft.xAxis ?? ''}
                  onChange={(e) => setDraft({ ...draft, xAxis: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#0D1730] border border-blue-400/20 text-sm text-white focus:outline-none focus:border-blue-400/60"
                >
                  <option value="">Select column...</option>
                  {(draft.type === 'scatter' ? measureColumns : allColumns).map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {showYAxis && (
              <div>
                <label className="block text-xs font-medium text-white/85 mb-1.5">
                  {draft.type === 'scatter' ? 'Y-Axis Measure' : 'Primary Metric (Optional for Count)'}
                </label>
                <select
                  value={draft.yAxis ?? ''}
                  onChange={(e) =>
                    setDraft({ ...draft, yAxis: e.target.value || undefined })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#0D1730] border border-blue-400/20 text-sm text-white focus:outline-none focus:border-blue-400/60"
                >
                  <option value="">Row Count (No numeric metric)</option>
                  {measureColumns.map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {showSecondary && (
              <div>
                <label className="block text-xs font-medium text-white/85 mb-1.5">
                  Secondary Metric (Optional)
                </label>
                <select
                  value={draft.secondaryMetric ?? ''}
                  onChange={(e) =>
                    setDraft({ ...draft, secondaryMetric: e.target.value || undefined })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#0D1730] border border-blue-400/20 text-sm text-white focus:outline-none focus:border-blue-400/60"
                >
                  <option value="">None</option>
                  {measureColumns.map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {showAggregation && (
              <div>
                <label className="block text-xs font-medium text-white/85 mb-1.5">
                  Aggregation
                </label>
                <select
                  value={draft.aggregation ?? 'sum'}
                  onChange={(e) =>
                    setDraft({ ...draft, aggregation: e.target.value as AggregationType })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#0D1730] border border-blue-400/20 text-sm text-white focus:outline-none focus:border-blue-400/60"
                >
                  {AGGREGATIONS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-white/85 mb-1.5">
                Color Theme
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(COLOR_PALETTES) as ColorPaletteId[]).map((pid) => {
                  const p = COLOR_PALETTES[pid];
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => setDraft({ ...draft, palette: pid })}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs border transition-colors cursor-pointer ${
                        draft.palette === pid
                          ? 'bg-blue-600/20 border-blue-400/60 text-white'
                          : 'bg-[#0D1730] border-blue-400/15 text-white/75 hover:text-white'
                      }`}
                    >
                      <span
                        className="flex items-center -space-x-1 shrink-0"
                        style={{
                          filter: inverseHue === 0 ? undefined : `hue-rotate(-${inverseHue}deg)`,
                        }}
                        aria-hidden="true"
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-black/30"
                          style={{ backgroundColor: p.series[0] }}
                        />
                        <span
                          className="w-3 h-3 rounded-full border border-black/30"
                          style={{ backgroundColor: p.series[1] }}
                        />
                      </span>
                      <span className="truncate">{p.label.split(' ')[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Live Preview */}
          <div className="lg:col-span-7 flex flex-col">
            <div className="text-xs font-medium text-white/75 mb-2">Live Preview</div>
            <div className="flex-1 min-h-[320px] rounded-xl bg-[#060B18] p-4 border border-blue-400/15">
              <div className={draft.type === 'kpi' ? 'h-40 max-w-sm mx-auto mt-12' : 'h-80'}>
                <ChartWidget
                  widget={draft}
                  filteredRows={filteredRows}
                  totalDatasetRows={totalDatasetRows}
                  totalSampleRows={totalSampleRows}
                  columns={analysis.columns}
                  isFiltered={false}
                  isEditable={false}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-blue-400/15 flex items-center justify-end gap-3 shrink-0 bg-[#070E1F]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-medium text-white/80 hover:text-white hover:bg-blue-500/10 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onSave(draft)}
            className="px-5 py-2 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors cursor-pointer"
          >
            {isNew ? 'Add to Dashboard' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
}
