import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  HelpCircle,
  Lightbulb,
  Lock,
  Maximize2,
  Minimize2,
  Plus,
  Table2,
  TrendingUp,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChartWidget } from '../components/charts/ChartWidget';
import { DataQualityHeatmap } from '../components/charts/DataQualityHeatmap';
import { ChartEditorModal } from '../components/dashboard/ChartEditorModal';
import { DashboardGrid } from '../components/dashboard/DashboardGrid';
import { DataEditModal } from '../components/dashboard/DataEditModal';
import { LiveDataEditor } from '../components/dashboard/LiveDataEditor';
import { SlicerPanel } from '../components/dashboard/SlicerPanel';
import { AppShell } from '../components/layout/AppShell';
import { getDashboardThemeFilter, useAppTheme } from '../components/theme/AppThemeContext';
import { APP_NAME } from '../config/brand';
import { useDatasetAutoReanalysis } from '../hooks/useDatasetAutoReanalysis';
import { exportDashboardToPdf, exportDashboardToPng } from '../report/reportGenerator';
import { useDashboardStore, useDatasetStore, useTemplateStore } from '../store/store';
import { DataRow, WidgetConfig } from '../types/analytics';
import { suggestNewWidgetConfig } from '../utils/widgetSuggester';
import { filterDatasetRows } from '../utils/chartDataProcessor';
import { formatNumber } from '../utils/formatters';

type WorkspaceTab = 'canvas' | 'data' | 'insights' | 'statistics' | 'quality';

function downloadCleanCsv(rows: DataRow[], orderedHeaders: string[], fileName: string) {
  if (rows.length === 0) return;
  const headers = orderedHeaders.length > 0 ? orderedHeaders : Object.keys(rows[0]);
  const cleanCell = (val: unknown) => {
    if (val === null || val === undefined) return '';
    const trimmed = typeof val === 'string' ? val.trim() : String(val);
    if (trimmed === '' || trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'undefined') {
      return '';
    }
    if (/[",\n\r]/.test(trimmed)) {
      return `"${trimmed.replace(/"/g, '""')}"`;
    }
    return trimmed;
  };
  const lines = [
    headers.map(cleanCell).join(','),
    ...rows.map((r) => headers.map((h) => cleanCell(r[h])).join(',')),
  ];
  // Include UTF-8 BOM for clean spreadsheet compatibility
  const blob = new Blob([`\uFEFF${lines.join('\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileName.replace(/[^a-z0-9_-]+/gi, '_').toLowerCase()}_clean.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function DashboardEditor() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const { theme } = useAppTheme();
  const dashboardThemeFilter = getDashboardThemeFilter(theme);

  const {
    dashboards,
    activeDashboardId,
    renameDashboard,
    updateLayouts,
    updateFilters,
    addWidget,
    updateWidget,
    removeWidget,
  } = useDashboardStore();
  const {
    datasets,
    updateDatasetCell,
    updateDatasetRow,
    addDatasetRow,
    deleteDatasetRow,
  } = useDatasetStore();
  const { saveDashboardAsTemplate } = useTemplateStore();

  const dashboard = useMemo(() => {
    if (id) return dashboards.find((b) => b.id === id);
    if (activeDashboardId) {
      const found = dashboards.find((b) => b.id === activeDashboardId);
      if (found) return found;
    }
    return dashboards[0];
  }, [id, activeDashboardId, dashboards]);

  const dataset = useMemo(() => {
    if (!dashboard) return undefined;
    return datasets.find((d) => d.id === dashboard.datasetId);
  }, [dashboard, datasets]);

  const { refreshKey } = useDatasetAutoReanalysis(dataset?.id);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('canvas');
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [showSlicers, setShowSlicers] = useState(true);
  const [showSummaryStrip, setShowSummaryStrip] = useState(true);
  const [isLayoutEditable, setIsLayoutEditable] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [editorState, setEditorState] = useState<{ widget: WidgetConfig; isNew: boolean } | null>(
    null
  );
  const [expandedWidget, setExpandedWidget] = useState<WidgetConfig | null>(null);
  const [dataEditModalOpen, setDataEditModalOpen] = useState(false);
  const [dataSavedMsg, setDataSavedMsg] = useState<string | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplCategory, setTplCategory] = useState('Custom Layout');
  const [tplSavedToast, setTplSavedToast] = useState(false);
  const [exporting, setExporting] = useState<'png' | 'pdf' | null>(null);

  const captureRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const sampleRows = dataset?.sampleRows ?? [];
  const analysis = dataset?.analysis ?? dashboard?.analysisSnapshot;

  const filteredRows = useMemo(() => {
    if (!dashboard) return [];
    return filterDatasetRows(sampleRows, dashboard.filters);
  }, [sampleRows, dashboard]);

  const isFiltered = useMemo(() => {
    if (!dashboard) return false;
    const catCount = Object.values(dashboard.filters.categorical || {}).reduce(
      (acc, arr) => acc + (arr?.length ?? 0),
      0
    );
    return catCount > 0 || Boolean(dashboard.filters.dateStart || dashboard.filters.dateEnd);
  }, [dashboard]);

  const activeFilterCount = useMemo(() => {
    if (!dashboard) return 0;
    const catCount = Object.values(dashboard.filters.categorical || {}).reduce(
      (acc, arr) => acc + (arr?.length ?? 0),
      0
    );
    return (
      catCount + (dashboard.filters.dateStart ? 1 : 0) + (dashboard.filters.dateEnd ? 1 : 0)
    );
  }, [dashboard]);

  if (!dashboard || !analysis) {
    return (
      <AppShell title="Dashboard Editor" breadcrumb={APP_NAME}>
        <div className="max-w-2xl mx-auto px-6 py-20 text-center space-y-5">
          <div className="dv-glass rounded-2xl p-10 space-y-4">
            <h2 className="font-display text-2xl font-bold text-white">
              No Dashboard Selected
            </h2>
            <p className="text-sm text-white/75 leading-relaxed">
              Upload a CSV, Excel, or JSON dataset first, or select a saved dashboard from the gallery.
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate('/upload')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Upload Dataset</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/dashboards')}
                className="px-4 py-2.5 rounded-lg bg-[#0D1730] border border-blue-400/20 text-white text-sm font-medium hover:border-blue-400/40 transition-colors cursor-pointer"
              >
                Dashboard Gallery
              </button>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  const handleTitleSave = () => {
    if (titleDraft.trim()) {
      renameDashboard(dashboard.id, titleDraft.trim());
    }
    setEditingTitle(false);
  };

  const handleCrossFilter = (column: string, value: string) => {
    const current = dashboard.filters.categorical?.[column] ?? [];
    const next = current.includes(value)
      ? current.filter((v) => v !== value)
      : [...current, value];
    updateFilters(dashboard.id, {
      ...dashboard.filters,
      categorical: {
        ...dashboard.filters.categorical,
        [column]: next,
      },
    });
  };

  const handleOpenAddWidget = () => {
    const suggested = suggestNewWidgetConfig(analysis, dashboard.widgets);
    setEditorState({ widget: suggested, isNew: true });
  };

  const handleSaveWidget = (widget: WidgetConfig) => {
    if (editorState?.isNew) {
      addWidget(dashboard.id, widget);
    } else {
      updateWidget(dashboard.id, widget);
    }
    setEditorState(null);
  };

  const handleExportPng = async () => {
    setExportMenuOpen(false);
    if (!captureRef.current) return;
    setExporting('png');
    try {
      await exportDashboardToPng(captureRef.current, dashboard.title);
    } finally {
      setExporting(null);
    }
  };

  const handleExportPdf = async () => {
    setExportMenuOpen(false);
    setExporting('pdf');
    try {
      await exportDashboardToPdf({ dashboard, analysis });
    } finally {
      setExporting(null);
    }
  };

  const handleExportCsv = () => {
    setExportMenuOpen(false);
    downloadCleanCsv(
      filteredRows,
      analysis.columns.map((c) => c.name),
      dashboard.title
    );
  };

  const handleSaveTemplate = () => {
    if (!tplName.trim()) return;
    saveDashboardAsTemplate({
      name: tplName,
      description: `Layout captured from ${dashboard.title}`,
      category: tplCategory,
      dashboard,
    });
    setTemplateModalOpen(false);
    setTplName('');
    setTplSavedToast(true);
    setTimeout(() => setTplSavedToast(false), 3000);
  };

  return (
    <AppShell
      title={dashboard.title}
      breadcrumb="Dashboards"
      hideHeader={isFullscreen}
    >
      <div
        className={`${isFullscreen ? 'min-h-screen bg-[#060B18]' : ''} px-4 sm:px-6 py-5 space-y-4 max-w-[1600px] lg:max-w-[min(1600px,calc(100vw-16rem))] mx-auto`}
      >
        {dataset && dataset.sampleRows.length < dataset.totalRows && (
          <div className="rounded-xl bg-amber-950/40 border border-amber-500/40 p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-100">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
              <p>
                This saved dataset contains {dataset.sampleRows.length.toLocaleString()} of{' '}
                {dataset.totalRows.toLocaleString()} uploaded rows. Re-upload the source file to
                include all rows.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/upload')}
              className="rounded-lg bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-500/30 transition-colors cursor-pointer"
            >
              Re-upload file
            </button>
          </div>
        )}

        {/* Top Workspace Header & Toolbar */}
        <div className="relative z-40 dv-glass rounded-xl px-4 py-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {editingTitle ? (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    onBlur={handleTitleSave}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleTitleSave();
                      if (e.key === 'Escape') setEditingTitle(false);
                    }}
                    autoFocus
                    aria-label="Edit dashboard title"
                    className="px-2.5 py-1 rounded-md bg-[#091124] border border-blue-400/50 text-base font-display font-semibold text-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleTitleSave}
                    className="p-1.5 rounded-md bg-blue-600 text-white cursor-pointer"
                    aria-label="Save title"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setTitleDraft(dashboard.title);
                    setEditingTitle(true);
                  }}
                  title="Click to rename dashboard"
                  className="text-left group flex flex-col min-w-0 cursor-pointer"
                >
                  <span className="font-display text-base sm:text-xl font-bold text-white group-hover:text-white/85 transition-colors truncate">
                    {dashboard.title}
                  </span>
                  <span className="text-xs text-white/75 font-mono-num">
                    {dashboard.datasetName} ·{' '}
                    {isFiltered
                      ? `${filteredRows.length.toLocaleString()} of ${sampleRows.length.toLocaleString()} rows`
                      : `${(dataset?.totalRows ?? analysis.totalRows).toLocaleString()} rows · ${analysis.columns.length} columns`}
                  </span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {activeTab === 'canvas' && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowSlicers((s) => !s)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                      showSlicers
                        ? 'bg-blue-600/20 border-blue-400/40 text-white'
                        : 'bg-[#0C152B] border-blue-400/20 text-white/80 hover:border-blue-400/40 hover:text-white'
                    }`}
                  >
                    <Filter className="w-3.5 h-3.5" />
                    <span>
                      Slicers{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsLayoutEditable((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                      isLayoutEditable
                        ? 'bg-[#0C152B] border-blue-400/25 text-white hover:border-blue-400/50'
                        : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                    }`}
                  >
                    {isLayoutEditable ? (
                      <>
                        <Unlock className="w-3.5 h-3.5 text-white/80" />
                        <span>Grid Unlocked</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        <span>Grid Locked</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenAddWidget}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Chart</span>
                  </button>
                </>
              )}

              {dataset && (
                <button
                  type="button"
                  onClick={() => setDataEditModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0C152B] border border-blue-400/25 text-white hover:border-blue-400/50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Table2 className="w-3.5 h-3.5 text-amber-300" />
                  <span>Edit Data</span>
                </button>
              )}

              <button
                type="button"
                disabled={filteredRows.length === 0}
                onClick={handleExportCsv}
                title="Download current filtered & edited dataset as a clean CSV"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0C152B] border border-emerald-400/30 text-emerald-200 hover:text-white hover:bg-emerald-500/15 hover:border-emerald-400/55 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span>Download Clean CSV</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setTplName(`${dashboard.title} Template`);
                  setTemplateModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0C152B] border border-blue-400/20 text-white/85 hover:text-white hover:border-blue-400/45 transition-colors cursor-pointer whitespace-nowrap"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>Save Template</span>
              </button>

              {/* Export Dropdown */}
              <div ref={exportMenuRef} className="relative">
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => setExportMenuOpen((o) => !o)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0C152B] border border-blue-400/25 text-white hover:border-blue-400/50 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5 text-white/80" />
                  <span>
                    {exporting === 'png'
                      ? 'Saving PNG...'
                      : exporting === 'pdf'
                        ? 'Building PDF...'
                        : 'Export'}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                </button>

                {exportMenuOpen && (
                  <div className="absolute right-0 top-full mt-1.5 z-40 w-52 rounded-xl bg-[#0A1226] border border-blue-400/25 shadow-2xl p-1.5 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => void handleExportPng()}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-white/90 hover:text-white hover:bg-blue-600/20 text-left transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-white/80" />
                      <span>Dashboard Screenshot (PNG)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExportPdf()}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-white/90 hover:text-white hover:bg-blue-600/20 text-left transition-colors cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-amber-300" />
                      <span>Multi-Page Report (PDF)</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-white/90 hover:text-white hover:bg-blue-600/20 text-left transition-colors cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Clean Filtered CSV</span>
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsFullscreen((f) => !f)}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                className="p-1.5 rounded-lg bg-[#0C152B] border border-blue-400/20 text-white/85 hover:text-white hover:border-blue-400/45 transition-colors cursor-pointer"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Workspace View Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-blue-400/12">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#070D1D] border border-blue-400/14 overflow-x-auto">
              {(
                [
                  { id: 'canvas', label: `Dashboard Canvas (${dashboard.widgets.length})` },
                  { id: 'data', label: `Live Data Editor (${sampleRows.length.toLocaleString()})` },
                  { id: 'insights', label: `Insights & Recommendations (${analysis.insights.length})` },
                  { id: 'statistics', label: `Statistics & Correlations (${analysis.statistics.length})` },
                  { id: 'quality', label: `Data Quality (${analysis.quality.completenessPercent}%)` },
                ] as { id: WorkspaceTab; label: string }[]
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === t.id
                      ? 'bg-blue-600/28 text-white border border-blue-400/35'
                      : 'text-white/75 hover:text-white border border-transparent'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {activeTab === 'canvas' && (
              <button
                type="button"
                onClick={() => setShowSummaryStrip((v) => !v)}
                className="text-xs text-white/75 hover:text-white transition-colors cursor-pointer"
              >
                {showSummaryStrip ? 'Hide Key Takeaways' : 'Show Key Takeaways'}
              </button>
            )}
          </div>
        </div>

        {dataSavedMsg && (
          <div className="rounded-lg bg-emerald-950/60 border border-emerald-500/40 px-4 py-2.5 text-xs text-emerald-200 flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{dataSavedMsg}</span>
          </div>
        )}

        {tplSavedToast && (
          <div className="rounded-lg bg-emerald-950/60 border border-emerald-500/40 px-4 py-2.5 text-xs text-emerald-200 flex items-center justify-between">
            <span>Template saved to your Template Gallery.</span>
            <button
              type="button"
              onClick={() => navigate('/templates')}
              className="font-semibold underline cursor-pointer"
            >
              Open Templates
            </button>
          </div>
        )}

        {/* TAB 1: DASHBOARD CANVAS */}
        {activeTab === 'canvas' && (
          <div className="space-y-4">
            {showSlicers && (
              <SlicerPanel
                analysis={analysis}
                sampleRows={sampleRows}
                filters={dashboard.filters}
                onChange={(next) => updateFilters(dashboard.id, next)}
              />
            )}

            {/* Key Findings Highlight Strip */}
            {showSummaryStrip && analysis.insights.length > 0 && (
              <div className="relative z-10 dv-glass rounded-xl px-4 py-3 grid grid-cols-1 md:grid-cols-3 gap-4">
                {analysis.insights.slice(0, 3).map((ins) => (
                  <div key={ins.id} className="space-y-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-white/70 capitalize">
                        {ins.category}
                      </span>
                      {ins.metricRef && (
                        <span className="font-mono-num text-[11px] font-semibold text-emerald-300">
                          {ins.metricRef}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-medium text-white line-clamp-1">
                      {ins.title}
                    </p>
                    <p className="text-[11px] text-white/75 line-clamp-2 leading-relaxed">
                      {ins.description}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {!dataset && (
              <div className="rounded-xl bg-amber-950/40 border border-amber-500/35 px-4 py-3 text-xs text-amber-200">
                The source dataset for this dashboard was removed from browser storage. Re-upload the dataset to populate live charts.
              </div>
            )}

            <div
              ref={captureRef}
              className="relative z-10 pb-8"
              data-refresh-key={refreshKey}
              style={{ filter: dashboardThemeFilter }}
            >
              <DashboardGrid
                datasetName={dataset?.name}
                widgets={dashboard.widgets}
                layouts={dashboard.layouts}
                filteredRows={filteredRows}
                allSampleRows={sampleRows}
                totalDatasetRows={dataset?.totalRows ?? analysis.totalRows}
                totalSampleRows={sampleRows.length}
                columns={analysis.columns}
                isFiltered={isFiltered}
                isEditable={isLayoutEditable && !isFullscreen}
                timeGranularity={dashboard.filters.timeGranularity ?? 'auto'}
                activeCategoricalFilters={dashboard.filters.categorical}
                onCrossFilter={handleCrossFilter}
                onUpdateCell={
                  dataset
                    ? (rowIndex, col, val) => updateDatasetCell(dataset.id, rowIndex, col, val)
                    : undefined
                }
                onSaveRow={
                  dataset
                    ? (rowIndex, updatedValues) =>
                        updateDatasetRow(dataset.id, rowIndex, updatedValues)
                    : undefined
                }
                onAddRow={
                  dataset
                    ? (newRow) => addDatasetRow(dataset.id, newRow)
                    : undefined
                }
                onDeleteRow={
                  dataset
                    ? (rowIndex) => deleteDatasetRow(dataset.id, rowIndex)
                    : undefined
                }
                onExpandWidget={(w) => setExpandedWidget(w)}
                onLayoutsChange={(nextLayouts) => updateLayouts(dashboard.id, nextLayouts)}
                onEditWidget={(widget) => setEditorState({ widget, isNew: false })}
                onRemoveWidget={(widgetId) => removeWidget(dashboard.id, widgetId)}
              />
            </div>
          </div>
        )}

        {/* TAB 2: LIVE DATA EDITOR */}
        {activeTab === 'data' && dataset && (
          <LiveDataEditor
            datasetName={dataset.name}
            sampleRows={sampleRows}
            totalRows={dataset.totalRows}
            columns={analysis.columns}
            onUpdateCell={(rowIndex, col, val) =>
              updateDatasetCell(dataset.id, rowIndex, col, val)
            }
            onSaveRow={(rowIndex, updatedValues) =>
              updateDatasetRow(dataset.id, rowIndex, updatedValues)
            }
            onAddRow={(newRow) => addDatasetRow(dataset.id, newRow)}
            onDeleteRow={(rowIndex) => deleteDatasetRow(dataset.id, rowIndex)}
          />
        )}

        {/* TAB 2: INSIGHTS & RECOMMENDATIONS */}
        {activeTab === 'insights' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pb-10">
            <div className="lg:col-span-7 space-y-4">
              <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-400" />
                <span>Automated Observations</span>
              </h2>
              <div className="space-y-3">
                {analysis.insights.map((ins) => (
                  <div key={ins.id} className="dv-glass rounded-xl p-5 space-y-1.5">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-sm font-semibold text-white">{ins.title}</h3>
                      {ins.metricRef && (
                        <span className="font-mono-num text-xs font-semibold text-emerald-300 shrink-0">
                          {ins.metricRef}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-white/80 leading-relaxed">{ins.description}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 space-y-6">
              <div className="space-y-3">
                <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-amber-400" />
                  <span>Recommended Actions</span>
                </h2>
                <div className="space-y-3">
                  {analysis.recommendations.map((rec) => (
                    <div key={rec.id} className="dv-glass rounded-xl p-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-white">{rec.title}</h3>
                        <span className="text-[11px] font-medium capitalize text-amber-300 shrink-0">
                          {rec.priority}
                        </span>
                      </div>
                      <p className="text-xs text-white/90 leading-relaxed">{rec.action}</p>
                      <p className="text-xs text-white/70 leading-relaxed">{rec.rationale}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-white/85" />
                  <span>Follow-Up Questions</span>
                </h2>
                <div className="dv-glass rounded-xl divide-y divide-blue-400/12">
                  {analysis.questions.map((q, idx) => (
                    <div key={idx} className="p-4 text-xs text-white/85 leading-relaxed">
                      <span className="font-mono-num text-amber-300 mr-2">0{idx + 1}.</span>
                      {q}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: STATISTICS & CORRELATIONS */}
        {activeTab === 'statistics' && (
          <div className="space-y-6 pb-10">
            <div className="dv-glass rounded-xl p-5 space-y-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Numeric Measure Summary
                </h2>
                <p className="text-xs text-white/75 mt-0.5">
                  Computed across {analysis.sampledRowsCount.toLocaleString()} dataset rows
                </p>
              </div>
              {analysis.statistics.length === 0 ? (
                <p className="text-xs text-white/75">No numeric measures detected.</p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-blue-400/15">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#091124] border-b border-blue-400/18 text-white/85">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Measure</th>
                        <th className="px-4 py-2.5 font-medium text-right">Count</th>
                        <th className="px-4 py-2.5 font-medium text-right">Mean</th>
                        <th className="px-4 py-2.5 font-medium text-right">Median</th>
                        <th className="px-4 py-2.5 font-medium text-right">Std Dev</th>
                        <th className="px-4 py-2.5 font-medium text-right">Min</th>
                        <th className="px-4 py-2.5 font-medium text-right">Max</th>
                        <th className="px-4 py-2.5 font-medium text-right">Q1 / Q3</th>
                        <th className="px-4 py-2.5 font-medium text-right">Outliers</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-blue-400/10">
                      {analysis.statistics.map((s) => {
                        const fmt = s.isCurrency
                          ? 'currency'
                          : s.isPercentage
                            ? 'percent'
                            : 'compact';
                        return (
                          <tr key={s.column} className="hover:bg-blue-500/6">
                            <td className="px-4 py-2.5 font-medium text-white whitespace-nowrap">
                              {s.column}
                            </td>
                            <td className="px-4 py-2.5 font-mono-num text-right text-white/80">
                              {s.count.toLocaleString()}
                            </td>
                            <td className="px-4 py-2.5 font-mono-num text-right text-white">
                              {formatNumber(s.mean, fmt)}
                            </td>
                            <td className="px-4 py-2.5 font-mono-num text-right text-white/95">
                              {formatNumber(s.median, fmt)}
                            </td>
                            <td className="px-4 py-2.5 font-mono-num text-right text-white/80">
                              {formatNumber(s.stdDev, fmt)}
                            </td>
                            <td className="px-4 py-2.5 font-mono-num text-right text-white/80">
                              {formatNumber(s.min, fmt)}
                            </td>
                            <td className="px-4 py-2.5 font-mono-num text-right text-white/80">
                              {formatNumber(s.max, fmt)}
                            </td>
                            <td className="px-4 py-2.5 font-mono-num text-right text-white/80 whitespace-nowrap">
                              {formatNumber(s.q1, fmt)} / {formatNumber(s.q3, fmt)}
                            </td>
                            <td className="px-4 py-2.5 font-mono-num text-right text-white/95">
                              {s.outlierCount}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {analysis.correlations.columns.length >= 2 && (
              <div className="dv-glass rounded-xl p-5 space-y-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-white">
                    Pearson Correlation Matrix
                  </h2>
                  <p className="text-xs text-white/75 mt-0.5">
                    Linear correlation coefficients (-1.00 to +1.00) between numeric measures
                  </p>
                </div>
                <div className="overflow-x-auto rounded-lg border border-blue-400/15">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#091124] border-b border-blue-400/18 text-white/85">
                      <tr>
                        <th className="px-3 py-2.5 font-medium">Measure</th>
                        {analysis.correlations.columns.map((c) => (
                          <th key={c} className="px-3 py-2.5 font-medium text-right whitespace-nowrap">
                            {c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-blue-400/10">
                      {analysis.correlations.columns.map((rowCol, rIdx) => (
                        <tr key={rowCol}>
                          <td className="px-3 py-2.5 font-medium text-white whitespace-nowrap">
                            {rowCol}
                          </td>
                          {analysis.correlations.matrix[rIdx].map((val, cIdx) => {
                            const abs = Math.abs(val);
                            const bg =
                              rIdx === cIdx
                                ? 'bg-blue-500/10 text-white/80'
                                : val >= 0.6
                                  ? 'bg-emerald-500/20 text-emerald-200'
                                  : val <= -0.6
                                    ? 'bg-rose-500/20 text-rose-200'
                                    : abs >= 0.35
                                      ? 'bg-blue-500/15 text-white'
                                      : 'text-white/75';
                            return (
                              <td
                                key={cIdx}
                                className={`px-3 py-2.5 font-mono-num text-right ${bg}`}
                              >
                                {val.toFixed(2)}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: DATA QUALITY & SCHEMA */}
        {activeTab === 'quality' && (
          <div className="space-y-6 pb-10">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="dv-glass rounded-xl p-5">
                <div className="text-xs text-white/75">Cell Completeness</div>
                <div className="font-mono-num text-2xl font-bold text-white mt-1">
                  {analysis.quality.completenessPercent}%
                </div>
              </div>
              <div className="dv-glass rounded-xl p-5">
                <div className="text-xs text-white/75">Duplicate Rows</div>
                <div className="font-mono-num text-2xl font-bold text-white mt-1">
                  {analysis.quality.duplicateRowCount.toLocaleString()}
                </div>
              </div>
              <div className="dv-glass rounded-xl p-5">
                <div className="text-xs text-white/75">Quality Alerts</div>
                <div className="font-mono-num text-2xl font-bold text-white mt-1">
                  {analysis.quality.issues.length}
                </div>
              </div>
            </div>

            <div className="dv-glass rounded-xl p-5 space-y-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Data Quality Heatmap
                </h2>
                <p className="text-xs text-white/75 mt-0.5">
                  Interactive D3 grid highlighting missing values, duplicates, and statistical IQR outliers across columns
                </p>
              </div>
              <div className="h-[290px]">
                <DataQualityHeatmap
                  rows={filteredRows}
                  columns={analysis.columns}
                  maxColumns={20}
                />
              </div>
            </div>

            {analysis.quality.issues.length === 0 ? (
              <div className="rounded-xl bg-emerald-950/35 border border-emerald-500/35 p-5 flex items-center gap-3 text-sm text-emerald-200">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                <span>All profiled columns passed missing-value, duplicate, and variance checks.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {analysis.quality.issues.map((issue) => (
                  <div
                    key={issue.id}
                    className="dv-glass rounded-xl p-4 flex items-start gap-3"
                  >
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        issue.severity === 'error'
                          ? 'text-rose-400'
                          : issue.severity === 'warning'
                            ? 'text-amber-400'
                            : 'text-white/80'
                      }`}
                    />
                    <div className="space-y-1">
                      <div className="text-sm font-semibold text-white">{issue.title}</div>
                      <p className="text-xs text-white/75 leading-relaxed">{issue.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="dv-glass rounded-xl p-5 space-y-3">
              <h2 className="font-display text-lg font-semibold text-white">
                Column Profile
              </h2>
              <div className="overflow-x-auto rounded-lg border border-blue-400/15">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#091124] border-b border-blue-400/18 text-white/85">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Column</th>
                      <th className="px-4 py-2.5 font-medium">Type</th>
                      <th className="px-4 py-2.5 font-medium">Role</th>
                      <th className="px-4 py-2.5 font-medium text-right">Unique</th>
                      <th className="px-4 py-2.5 font-medium text-right">Missing</th>
                      <th className="px-4 py-2.5 font-medium">Sample Values</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-400/10">
                    {analysis.columns.map((c) => (
                      <tr key={c.name} className="hover:bg-blue-500/6">
                        <td className="px-4 py-2.5 font-medium text-white whitespace-nowrap">
                          {c.name}
                        </td>
                        <td className="px-4 py-2.5 text-emerald-300 capitalize whitespace-nowrap">
                          {c.type}
                        </td>
                        <td className="px-4 py-2.5 text-white/85 capitalize whitespace-nowrap">
                          {c.role}
                        </td>
                        <td className="px-4 py-2.5 font-mono-num text-right text-white/85">
                          {c.uniqueCount.toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 font-mono-num text-right text-white/85">
                          {c.nullPercent}%
                        </td>
                        <td className="px-4 py-2.5 text-white/75 max-w-xs truncate">
                          {c.sampleValues.join(', ') || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Chart Editor Modal */}
      {editorState && (
        <ChartEditorModal
          initialWidget={editorState.widget}
          isNew={editorState.isNew}
          analysis={analysis}
          filteredRows={filteredRows}
          totalDatasetRows={dataset?.totalRows ?? analysis.totalRows}
          totalSampleRows={sampleRows.length}
          onSave={handleSaveWidget}
          onClose={() => setEditorState(null)}
        />
      )}

      {/* Expanded Chart Focus Modal */}
      {expandedWidget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-5xl h-[75vh] flex flex-col rounded-2xl bg-[#081024] border border-blue-400/25 shadow-2xl overflow-hidden">
            <div className="px-5 py-3 border-b border-blue-400/15 flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  {expandedWidget.title}
                </h3>
                {expandedWidget.subtitle && (
                  <p className="text-xs text-white/75">{expandedWidget.subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setExpandedWidget(null)}
                aria-label="Close expanded chart"
                className="p-2 rounded-lg text-white/75 hover:text-white hover:bg-blue-500/15 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 min-h-0 p-4">
              <ChartWidget
                widget={expandedWidget}
                filteredRows={filteredRows}
                totalDatasetRows={dataset?.totalRows ?? analysis.totalRows}
                totalSampleRows={sampleRows.length}
                columns={analysis.columns}
                isFiltered={isFiltered}
                isEditable={false}
                timeGranularity={dashboard.filters.timeGranularity ?? 'auto'}
                activeCategoricalFilters={dashboard.filters.categorical}
                onCrossFilter={handleCrossFilter}
              />
            </div>
          </div>
        </div>
      )}

      {/* Save As Template Modal */}
      {templateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl bg-[#091124] border border-blue-400/25 p-6 space-y-4 shadow-2xl"
          >
            <h3 className="font-display text-lg font-semibold text-white">
              Save Dashboard as Template
            </h3>
            <p className="text-xs text-white/75">
              Reuse this chart arrangement and visualization types with any future dataset.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-white/85 mb-1">
                  Template Name
                </label>
                <input
                  type="text"
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0D1730] border border-blue-400/20 text-sm text-white focus:outline-none focus:border-blue-400/60"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-white/85 mb-1">
                  Category
                </label>
                <input
                  type="text"
                  value={tplCategory}
                  onChange={(e) => setTplCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0D1730] border border-blue-400/20 text-sm text-white focus:outline-none focus:border-blue-400/60"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTemplateModalOpen(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-white/80 hover:text-white hover:bg-blue-500/10 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveTemplate}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
              >
                Save Template
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Sortable, Editable Dataset Table Modal */}
      {dataEditModalOpen && dataset && (
        <DataEditModal
          dataset={dataset}
          onSaved={(count) => {
            setDataSavedMsg(
              `Saved ${count} cell ${count === 1 ? 'edit' : 'edits'} and re-analyzed all charts, KPIs, and insights.`
            );
            setTimeout(() => setDataSavedMsg(null), 3500);
          }}
          onClose={() => setDataEditModalOpen(false)}
        />
      )}
    </AppShell>
  );
}
