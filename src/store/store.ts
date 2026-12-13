import { del, get, set } from 'idb-keyval';
import { create } from 'zustand';
import { createJSONStorage, persist, StateStorage } from 'zustand/middleware';
import { buildDefaultResponsiveLayouts } from '../analysis/chartSelector';
import { runAnalysisEngine } from '../analysis/engine';
import {
  AnalysisResult,
  DashboardFilters,
  DashboardRecord,
  DataRow,
  DatasetRecord,
  ResponsiveLayoutMap,
  SessionDraftSnapshot,
  TemplateRecord,
  WidgetConfig,
} from '../types/analytics';
import { parseNumericValue } from '../utils/dataParser';

// Preserve existing browser data while moving to Dyzora storage names.
const LEGACY_STORAGE_KEYS: Record<string, string> = {
  'dyzora-datasets': 'ai-dashboard-data',
  'dyzora-dashboards': 'ai-dashboard-boards',
  'dyzora-templates': 'ai-dashboard-templates',
};

const idbStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    let value = await get<string>(name);
    if (value !== undefined) return value;

    const legacyKey = LEGACY_STORAGE_KEYS[name];
    if (!legacyKey) return null;

    value = await get<string>(legacyKey);
    if (value === undefined) return null;

    await set(name, value);
    await del(legacyKey);
    return value;
  },
  setItem: async (name: string, value: string): Promise<void> => {
    await set(name, value);
  },
  removeItem: async (name: string): Promise<void> => {
    await del(name);
  },
};

function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

// ============================================================================
// 1. Dataset Store
// ============================================================================

interface DatasetState {
  datasets: DatasetRecord[];
  addDataset: (dataset: Omit<DatasetRecord, 'id' | 'uploadedAt'>) => DatasetRecord;
  updateDatasetAnalysis: (
    id: string,
    analysis: AnalysisResult,
    analyzedRevision?: number
  ) => void;
  updateDatasetCell: (id: string, rowIndex: number, column: string, rawValue: string) => void;
  updateDatasetRow: (
    id: string,
    rowIndex: number,
    updatedValues: Record<string, string>
  ) => void;
  addDatasetRow: (id: string, newRow: DataRow) => void;
  deleteDatasetRow: (id: string, rowIndex: number) => void;
  applyDatasetEditsAndAnalysis: (
    id: string,
    nextSampleRows: DataRow[],
    nextAnalysis: AnalysisResult
  ) => void;
  triggerDatasetReanalysis: (id: string) => void;
  removeDataset: (id: string) => void;
  getDataset: (id: string) => DatasetRecord | undefined;
}

export function coerceEditedValue(
  rawValue: string,
  colRole?: string
): string | number | null {
  const trimmed = rawValue.trim();
  if (trimmed === '') return null;
  if (colRole === 'measure') {
    const num = parseNumericValue(trimmed);
    if (num !== null && /^[+-]?(\d+\.?\d*|\.\d+)$/.test(trimmed.replace(/[,$€£¥%]/g, ''))) {
      return num;
    }
  }
  return rawValue;
}

export const useDatasetStore = create<DatasetState>()(
  persist(
    (setState, getState) => ({
      datasets: [],
      addDataset: (payload) => {
        const newDataset: DatasetRecord = {
          ...payload,
          id: createId('ds'),
          uploadedAt: new Date().toISOString(),
          dataRevision: 1,
          lastAnalyzedRevision: 1,
        };
        setState((state) => ({
          datasets: [newDataset, ...state.datasets],
        }));
        return newDataset;
      },
      updateDatasetAnalysis: (id, analysis, analyzedRevision) => {
        setState((state) => ({
          datasets: state.datasets.map((d) =>
            d.id === id
              ? {
                  ...d,
                  analysis,
                  columns: analysis.columns,
                  lastAnalyzedRevision:
                    analyzedRevision !== undefined
                      ? analyzedRevision
                      : d.dataRevision ?? d.lastAnalyzedRevision ?? 1,
                }
              : d
          ),
        }));
      },
      updateDatasetCell: (id, rowIndex, column, rawValue) => {
        const ds = getState().datasets.find((d) => d.id === id);
        if (!ds || rowIndex < 0 || rowIndex >= ds.sampleRows.length) return;

        const colProfile = ds.columns.find((c) => c.name === column);
        const coerced = coerceEditedValue(rawValue, colProfile?.role);
        const nextSampleRows = ds.sampleRows.map((row, idx) =>
          idx === rowIndex ? { ...row, [column]: coerced } : row
        );
        const nextRevision = (ds.dataRevision ?? 1) + 1;

        setState((state) => ({
          datasets: state.datasets.map((d) =>
            d.id === id
              ? {
                  ...d,
                  sampleRows: nextSampleRows,
                  previewRows: nextSampleRows.slice(0, 50),
                  dataRevision: nextRevision,
                }
              : d
          ),
        }));
      },
      updateDatasetRow: (id, rowIndex, updatedValues) => {
        const ds = getState().datasets.find((d) => d.id === id);
        if (!ds || rowIndex < 0 || rowIndex >= ds.sampleRows.length) return;

        const existingRow = ds.sampleRows[rowIndex];
        const nextRow: DataRow = { ...existingRow };

        for (const col of ds.columns) {
          if (Object.prototype.hasOwnProperty.call(updatedValues, col.name)) {
            nextRow[col.name] = coerceEditedValue(updatedValues[col.name], col.role);
          }
        }

        const nextSampleRows = ds.sampleRows.map((row, idx) =>
          idx === rowIndex ? nextRow : row
        );
        const nextRevision = (ds.dataRevision ?? 1) + 1;

        setState((state) => ({
          datasets: state.datasets.map((d) =>
            d.id === id
              ? {
                  ...d,
                  sampleRows: nextSampleRows,
                  previewRows: nextSampleRows.slice(0, 50),
                  dataRevision: nextRevision,
                }
              : d
          ),
        }));
      },
      addDatasetRow: (id, newRow) => {
        const ds = getState().datasets.find((d) => d.id === id);
        if (!ds) return;

        const normalized: DataRow = {};
        for (const col of ds.columns) {
          const raw = newRow[col.name];
          normalized[col.name] =
            typeof raw === 'string' ? coerceEditedValue(raw, col.role) : raw ?? null;
        }

        const nextSampleRows = [normalized, ...ds.sampleRows];
        const nextTotalRows = ds.totalRows + 1;
        const nextRevision = (ds.dataRevision ?? 1) + 1;

        setState((state) => ({
          datasets: state.datasets.map((d) =>
            d.id === id
              ? {
                  ...d,
                  totalRows: nextTotalRows,
                  sampleRows: nextSampleRows,
                  previewRows: nextSampleRows.slice(0, 50),
                  dataRevision: nextRevision,
                }
              : d
          ),
        }));
      },
      deleteDatasetRow: (id, rowIndex) => {
        const ds = getState().datasets.find((d) => d.id === id);
        if (!ds || rowIndex < 0 || rowIndex >= ds.sampleRows.length) return;

        const nextSampleRows = ds.sampleRows.filter((_, idx) => idx !== rowIndex);
        const nextTotalRows = Math.max(0, ds.totalRows - 1);
        const nextRevision = (ds.dataRevision ?? 1) + 1;

        setState((state) => ({
          datasets: state.datasets.map((d) =>
            d.id === id
              ? {
                  ...d,
                  totalRows: nextTotalRows,
                  sampleRows: nextSampleRows,
                  previewRows: nextSampleRows.slice(0, 50),
                  dataRevision: nextRevision,
                }
              : d
          ),
        }));
      },
      applyDatasetEditsAndAnalysis: (id, nextSampleRows, nextAnalysis) => {
        const ds = getState().datasets.find((d) => d.id === id);
        if (!ds) return;
        const nextRevision = (ds.dataRevision ?? 1) + 1;
        setState((state) => ({
          datasets: state.datasets.map((d) =>
            d.id === id
              ? {
                  ...d,
                  sampleRows: nextSampleRows,
                  previewRows: nextSampleRows.slice(0, 50),
                  columns: nextAnalysis.columns,
                  analysis: nextAnalysis,
                  dataRevision: nextRevision,
                  lastAnalyzedRevision: nextRevision,
                }
              : d
          ),
        }));
        useDashboardStore.getState().syncAnalysisForDataset(id, nextAnalysis, ds.totalRows);
      },
      triggerDatasetReanalysis: (id) => {
        const ds = getState().datasets.find((d) => d.id === id);
        if (!ds) return;
        const nextRevision = (ds.dataRevision ?? 1) + 1;
        setState((state) => ({
          datasets: state.datasets.map((d) =>
            d.id === id ? { ...d, dataRevision: nextRevision } : d
          ),
        }));
      },
      removeDataset: (id) => {
        setState((state) => ({
          datasets: state.datasets.filter((d) => d.id !== id),
        }));
      },
      getDataset: (id) => getState().datasets.find((d) => d.id === id),
    }),
    {
      name: 'dyzora-datasets',
      storage: createJSONStorage(() => idbStorage),
    }
  )
);

// ============================================================================
// 2. Dashboard Store
// ============================================================================

const SESSION_DRAFT_KEY = 'axiom_session_draft_v1';
const SESSION_RECOVERY_BACKUP_KEY = 'axiom_session_recovery_v1';
const CURRENT_TAB_BOOT_ID = `boot-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
let currentSessionChangeCount = 0;

function readInitialRecoverableSession(): SessionDraftSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      window.sessionStorage.getItem(SESSION_DRAFT_KEY) ||
      window.localStorage.getItem(SESSION_RECOVERY_BACKUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SessionDraftSnapshot;
    if (
      !parsed ||
      !parsed.dashboardId ||
      parsed.tabBootId === CURRENT_TAB_BOOT_ID ||
      parsed.changeCount <= 0
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeSessionDraft(board: DashboardRecord | undefined) {
  if (typeof window === 'undefined' || !board) return;
  currentSessionChangeCount += 1;
  const snapshot: SessionDraftSnapshot = {
    tabBootId: CURRENT_TAB_BOOT_ID,
    dashboardId: board.id,
    dashboardTitle: board.title,
    datasetId: board.datasetId,
    widgets: board.widgets,
    layouts: board.layouts,
    filters: board.filters,
    savedAt: new Date().toISOString(),
    changeCount: currentSessionChangeCount,
  };
  const serialized = JSON.stringify(snapshot);
  try {
    window.sessionStorage.setItem(SESSION_DRAFT_KEY, serialized);
    window.localStorage.setItem(SESSION_RECOVERY_BACKUP_KEY, serialized);
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function clearSessionDraftStorage() {
  if (typeof window === 'undefined') return;
  currentSessionChangeCount = 0;
  try {
    window.sessionStorage.removeItem(SESSION_DRAFT_KEY);
    window.localStorage.removeItem(SESSION_RECOVERY_BACKUP_KEY);
  } catch {
    // Ignore storage errors
  }
}

interface DashboardState {
  dashboards: DashboardRecord[];
  activeDashboardId: string | null;
  recoverableSession: SessionDraftSnapshot | null;
  setActiveDashboard: (id: string | null) => void;
  recoverLastSession: () => string | null;
  dismissSessionRecovery: () => void;
  createDashboardFromAnalysis: (params: {
    title: string;
    dataset: DatasetRecord;
    analysis: AnalysisResult;
  }) => DashboardRecord;
  createDashboardFromTemplate: (params: {
    template: TemplateRecord;
    dataset: DatasetRecord;
  }) => DashboardRecord;
  renameDashboard: (id: string, title: string) => void;
  deleteDashboard: (id: string) => void;
  updateLayouts: (id: string, layouts: ResponsiveLayoutMap) => void;
  updateFilters: (id: string, filters: DashboardFilters) => void;
  addWidget: (dashboardId: string, widget: WidgetConfig) => void;
  updateWidget: (dashboardId: string, widget: WidgetConfig) => void;
  removeWidget: (dashboardId: string, widgetId: string) => void;
  syncAnalysisForDataset: (datasetId: string, analysis: AnalysisResult, totalRows: number) => void;
  getDashboard: (id: string) => DashboardRecord | undefined;
}

export const useDashboardStore = create<DashboardState>()(
  persist(
    (setState, getState) => ({
      dashboards: [],
      activeDashboardId: null,
      recoverableSession: readInitialRecoverableSession(),
      setActiveDashboard: (id) => setState({ activeDashboardId: id }),

      recoverLastSession: () => {
        const snap = getState().recoverableSession;
        if (!snap) return null;
        const exists = getState().dashboards.some((b) => b.id === snap.dashboardId);
        if (!exists) {
          clearSessionDraftStorage();
          setState({ recoverableSession: null });
          return null;
        }
        setState((state) => ({
          dashboards: state.dashboards.map((b) =>
            b.id === snap.dashboardId
              ? {
                  ...b,
                  title: snap.dashboardTitle,
                  widgets: snap.widgets,
                  layouts: snap.layouts,
                  filters: snap.filters,
                  updatedAt: new Date().toISOString(),
                }
              : b
          ),
          activeDashboardId: snap.dashboardId,
          recoverableSession: null,
        }));
        clearSessionDraftStorage();
        return snap.dashboardId;
      },

      dismissSessionRecovery: () => {
        clearSessionDraftStorage();
        setState({ recoverableSession: null });
      },

      createDashboardFromAnalysis: ({ title, dataset, analysis }) => {
        const now = new Date().toISOString();
        const defaultFilters: DashboardFilters = {
          categorical: {},
          dateColumn: analysis.dateColumns[0],
        };
        const board: DashboardRecord = {
          id: createId('board'),
          title,
          description: `${dataset.totalRows.toLocaleString()} rows · ${dataset.columns.length} columns`,
          datasetId: dataset.id,
          datasetName: dataset.name,
          createdAt: now,
          updatedAt: now,
          widgets: analysis.suggestedWidgets,
          layouts: analysis.suggestedLayouts,
          filters: defaultFilters,
          analysisSnapshot: analysis,
        };
        setState((state) => ({
          dashboards: [board, ...state.dashboards],
          activeDashboardId: board.id,
        }));
        return board;
      },

      createDashboardFromTemplate: ({ template, dataset }) => {
        const analysis = dataset.analysis;
        const { measures, dimensions, dateColumns } = analysis;
        const widgets: WidgetConfig[] = [];

        template.widgetBlueprints.forEach((bp, idx) => {
          const id = `tpl-w-${idx}-${Date.now().toString(36)}`;
          const meas0 = measures[idx % Math.max(measures.length, 1)];
          const meas1 = measures[(idx + 1) % Math.max(measures.length, 1)];
          const dim0 = dimensions[idx % Math.max(dimensions.length, 1)];
          const date0 = dateColumns[0] ?? dim0;

          if (bp.type === 'kpi') {
            const metricCol = bp.roleRequirement === 'measure' ? meas0 : undefined;
            widgets.push({
              id,
              type: 'kpi',
              title: metricCol
                ? `${bp.aggregation === 'avg' ? 'Average' : 'Total'} ${metricCol.replace(/_/g, ' ')}`
                : 'Total Records',
              yAxis: metricCol,
              aggregation: bp.aggregation ?? (metricCol ? 'sum' : 'count'),
              palette: bp.palette,
            });
          } else if (bp.type === 'line' || bp.type === 'area') {
            widgets.push({
              id,
              type: bp.type,
              title: meas0 ? `${meas0.replace(/_/g, ' ')} Trajectory` : 'Record Trajectory',
              xAxis: date0,
              yAxis: meas0,
              aggregation: bp.aggregation ?? 'sum',
              palette: bp.palette,
              showGrid: true,
              showLegend: false,
            });
          } else if (bp.type === 'scatter') {
            if (measures.length >= 2) {
              widgets.push({
                id,
                type: 'scatter',
                title: `${measures[0].replace(/_/g, ' ')} vs ${measures[1].replace(/_/g, ' ')}`,
                xAxis: measures[0],
                yAxis: measures[1],
                palette: bp.palette,
                showGrid: true,
                limit: 250,
              });
            }
          } else if (bp.type === 'table') {
            widgets.push({
              id,
              type: 'table',
              title: 'Dataset Preview',
              palette: bp.palette,
              limit: 50,
            });
          } else {
            widgets.push({
              id,
              type: bp.type,
              title: meas0 && dim0
                ? `${meas0.replace(/_/g, ' ')} by ${dim0.replace(/_/g, ' ')}`
                : `Distribution by ${dim0 ?? 'Category'}`,
              xAxis: dim0,
              yAxis: meas0,
              secondaryMetric: bp.type === 'stacked_bar' && meas1 !== meas0 ? meas1 : undefined,
              aggregation: bp.aggregation ?? (meas0 ? 'sum' : 'count'),
              palette: bp.palette,
              showLegend: bp.type === 'pie' || bp.type === 'donut' || bp.type === 'stacked_bar',
              showGrid: bp.type !== 'pie' && bp.type !== 'donut',
              limit: bp.type === 'pie' || bp.type === 'donut' ? 7 : 10,
            });
          }
        });

        const layouts = buildDefaultResponsiveLayouts(widgets);
        const now = new Date().toISOString();
        const board: DashboardRecord = {
          id: createId('board'),
          title: `${dataset.name} — ${template.name}`,
          description: `Built from template "${template.name}"`,
          datasetId: dataset.id,
          datasetName: dataset.name,
          createdAt: now,
          updatedAt: now,
          widgets,
          layouts,
          filters: { categorical: {}, dateColumn: analysis.dateColumns[0] },
          analysisSnapshot: analysis,
        };

        setState((state) => ({
          dashboards: [board, ...state.dashboards],
          activeDashboardId: board.id,
        }));
        return board;
      },

      renameDashboard: (id, title) => {
        const clean = title.trim();
        if (!clean) return;
        let updatedBoard: DashboardRecord | undefined;
        setState((state) => ({
          dashboards: state.dashboards.map((b) => {
            if (b.id !== id) return b;
            updatedBoard = { ...b, title: clean, updatedAt: new Date().toISOString() };
            return updatedBoard;
          }),
        }));
        writeSessionDraft(updatedBoard);
      },

      deleteDashboard: (id) => {
        setState((state) => {
          const nextRecoverable =
            state.recoverableSession?.dashboardId === id ? null : state.recoverableSession;
          if (!nextRecoverable && state.recoverableSession?.dashboardId === id) {
            clearSessionDraftStorage();
          }
          return {
            dashboards: state.dashboards.filter((b) => b.id !== id),
            activeDashboardId: state.activeDashboardId === id ? null : state.activeDashboardId,
            recoverableSession: nextRecoverable,
          };
        });
      },

      updateLayouts: (id, layouts) => {
        const current = getState().dashboards.find((b) => b.id === id);
        if (!current || JSON.stringify(current.layouts) === JSON.stringify(layouts)) {
          return;
        }
        let updatedBoard: DashboardRecord | undefined;
        setState((state) => ({
          dashboards: state.dashboards.map((b) => {
            if (b.id !== id) return b;
            updatedBoard = { ...b, layouts, updatedAt: new Date().toISOString() };
            return updatedBoard;
          }),
        }));
        writeSessionDraft(updatedBoard);
      },

      updateFilters: (id, filters) => {
        const current = getState().dashboards.find((b) => b.id === id);
        if (!current || JSON.stringify(current.filters) === JSON.stringify(filters)) {
          return;
        }
        let updatedBoard: DashboardRecord | undefined;
        setState((state) => ({
          dashboards: state.dashboards.map((b) => {
            if (b.id !== id) return b;
            updatedBoard = { ...b, filters, updatedAt: new Date().toISOString() };
            return updatedBoard;
          }),
        }));
        writeSessionDraft(updatedBoard);
      },

      addWidget: (dashboardId, widget) => {
        let updatedBoard: DashboardRecord | undefined;
        setState((state) => ({
          dashboards: state.dashboards.map((b) => {
            if (b.id !== dashboardId) return b;
            const nextWidgets = [...b.widgets, widget];
            const isKpi = widget.type === 'kpi';
            const isTable = widget.type === 'table' || widget.type === 'quality_heatmap';
            const wLg = isKpi ? 3 : isTable ? 12 : 6;
            const hLg = isKpi ? 2 : isTable ? 5 : 4;
            const maxYLg = b.layouts.lg.reduce((max, item) => Math.max(max, item.y + item.h), 0);
            const maxYMd = b.layouts.md.reduce((max, item) => Math.max(max, item.y + item.h), 0);
            const maxYSm = b.layouts.sm.reduce((max, item) => Math.max(max, item.y + item.h), 0);
            const maxYXs = b.layouts.xs.reduce((max, item) => Math.max(max, item.y + item.h), 0);

            updatedBoard = {
              ...b,
              widgets: nextWidgets,
              layouts: {
                lg: [...b.layouts.lg, { i: widget.id, x: 0, y: maxYLg, w: wLg, h: hLg, minW: 2, minH: 2 }],
                md: [...b.layouts.md, { i: widget.id, x: 0, y: maxYMd, w: isKpi ? 4 : 8, h: hLg, minW: 2, minH: 2 }],
                sm: [...b.layouts.sm, { i: widget.id, x: 0, y: maxYSm, w: isKpi ? 2 : 4, h: hLg, minW: 2, minH: 2 }],
                xs: [...b.layouts.xs, { i: widget.id, x: 0, y: maxYXs, w: 2, h: hLg, minW: 2, minH: 2 }],
              },
              updatedAt: new Date().toISOString(),
            };
            return updatedBoard;
          }),
        }));
        writeSessionDraft(updatedBoard);
      },

      updateWidget: (dashboardId, widget) => {
        let updatedBoard: DashboardRecord | undefined;
        setState((state) => ({
          dashboards: state.dashboards.map((b) => {
            if (b.id !== dashboardId) return b;
            updatedBoard = {
              ...b,
              widgets: b.widgets.map((w) => (w.id === widget.id ? widget : w)),
              updatedAt: new Date().toISOString(),
            };
            return updatedBoard;
          }),
        }));
        writeSessionDraft(updatedBoard);
      },

      removeWidget: (dashboardId, widgetId) => {
        let updatedBoard: DashboardRecord | undefined;
        setState((state) => ({
          dashboards: state.dashboards.map((b) => {
            if (b.id !== dashboardId) return b;
            updatedBoard = {
              ...b,
              widgets: b.widgets.filter((w) => w.id !== widgetId),
              layouts: {
                lg: b.layouts.lg.filter((l) => l.i !== widgetId),
                md: b.layouts.md.filter((l) => l.i !== widgetId),
                sm: b.layouts.sm.filter((l) => l.i !== widgetId),
                xs: b.layouts.xs.filter((l) => l.i !== widgetId),
              },
              updatedAt: new Date().toISOString(),
            };
            return updatedBoard;
          }),
        }));
        writeSessionDraft(updatedBoard);
      },

      syncAnalysisForDataset: (datasetId, analysis, totalRows) => {
        setState((state) => ({
          dashboards: state.dashboards.map((b) =>
            b.datasetId === datasetId
              ? {
                  ...b,
                  description: `${totalRows.toLocaleString()} rows · ${analysis.columns.length} columns`,
                  analysisSnapshot: analysis,
                  updatedAt: new Date().toISOString(),
                }
              : b
          ),
        }));
      },

      getDashboard: (id) => getState().dashboards.find((b) => b.id === id),
    }),
    {
      name: 'dyzora-dashboards',
      storage: createJSONStorage(() => idbStorage),
      partialize: (state) => ({
        dashboards: state.dashboards,
        activeDashboardId: state.activeDashboardId,
      }),
    }
  )
);

// ============================================================================
// 3. Template Store
// ============================================================================

const BUILT_IN_TEMPLATES: TemplateRecord[] = [
  {
    id: 'tpl-executive-pulse',
    name: 'Executive KPI & Trend Pulse',
    description: 'Four top-line KPIs paired with a time-series area trajectory, segment bar ranking, and donut share.',
    category: 'Executive Overview',
    isBuiltIn: true,
    createdAt: '2026-01-15T00:00:00.000Z',
    usageCount: 0,
    widgetBlueprints: [
      { type: 'kpi', titlePattern: 'Record Volume', roleRequirement: 'any', palette: 'cobalt', aggregation: 'count', w: 3, h: 2 },
      { type: 'kpi', titlePattern: 'Primary Sum', roleRequirement: 'measure', palette: 'cyan', aggregation: 'sum', w: 3, h: 2 },
      { type: 'kpi', titlePattern: 'Primary Average', roleRequirement: 'measure', palette: 'emerald', aggregation: 'avg', w: 3, h: 2 },
      { type: 'area', titlePattern: 'Metric Over Time', roleRequirement: 'date_measure', palette: 'cobalt', w: 6, h: 4 },
      { type: 'bar', titlePattern: 'Category Comparison', roleRequirement: 'dimension_measure', palette: 'cyan', w: 6, h: 4 },
      { type: 'donut', titlePattern: 'Segment Share', roleRequirement: 'dimension_measure', palette: 'violet', w: 6, h: 4 },
      { type: 'table', titlePattern: 'Records Table', roleRequirement: 'any', palette: 'cobalt', w: 12, h: 5 },
    ],
  },
  {
    id: 'tpl-correlation-lab',
    name: 'Statistical & Correlation Workbench',
    description: 'Focused on multi-metric comparisons, stacked distributions, and scatter correlation analysis.',
    category: 'Deep Exploration',
    isBuiltIn: true,
    createdAt: '2026-01-15T00:00:00.000Z',
    usageCount: 0,
    widgetBlueprints: [
      { type: 'kpi', titlePattern: 'Total Records', roleRequirement: 'any', palette: 'cobalt', aggregation: 'count', w: 3, h: 2 },
      { type: 'kpi', titlePattern: 'Measure Mean', roleRequirement: 'measure', palette: 'amber', aggregation: 'avg', w: 3, h: 2 },
      { type: 'scatter', titlePattern: 'Correlation Plot', roleRequirement: 'two_measures', palette: 'violet', w: 6, h: 4 },
      { type: 'stacked_bar', titlePattern: 'Dual-Metric Breakdown', roleRequirement: 'dimension_measure', palette: 'emerald', w: 6, h: 4 },
      { type: 'line', titlePattern: 'Trend Line', roleRequirement: 'date_measure', palette: 'cyan', w: 6, h: 4 },
      { type: 'table', titlePattern: 'Data Slice', roleRequirement: 'any', palette: 'cobalt', w: 12, h: 5 },
    ],
  },
  {
    id: 'tpl-category-breakdown',
    name: 'Segment & Distribution Report',
    description: 'Highlights categorical hierarchies, proportional pie/donut splits, and granular row inspection.',
    category: 'Segment Reporting',
    isBuiltIn: true,
    createdAt: '2026-01-15T00:00:00.000Z',
    usageCount: 0,
    widgetBlueprints: [
      { type: 'kpi', titlePattern: 'Sample Count', roleRequirement: 'any', palette: 'cobalt', aggregation: 'count', w: 3, h: 2 },
      { type: 'bar', titlePattern: 'Primary Segment Bar', roleRequirement: 'dimension_measure', palette: 'cobalt', w: 6, h: 4 },
      { type: 'pie', titlePattern: 'Proportional Share', roleRequirement: 'dimension', palette: 'emerald', w: 6, h: 4 },
      { type: 'bar', titlePattern: 'Secondary Segment Bar', roleRequirement: 'dimension_measure', palette: 'amber', w: 6, h: 4 },
      { type: 'table', titlePattern: 'Full Table Preview', roleRequirement: 'any', palette: 'cobalt', w: 12, h: 5 },
    ],
  },
];

interface TemplateState {
  templates: TemplateRecord[];
  saveDashboardAsTemplate: (params: {
    name: string;
    description: string;
    category: string;
    dashboard: DashboardRecord;
  }) => TemplateRecord;
  incrementUsage: (id: string) => void;
  deleteTemplate: (id: string) => void;
}

export const useTemplateStore = create<TemplateState>()(
  persist(
    (setState) => ({
      templates: BUILT_IN_TEMPLATES,

      saveDashboardAsTemplate: ({ name, description, category, dashboard }) => {
        const blueprints = dashboard.widgets.map((w) => {
          const layoutItem = dashboard.layouts.lg.find((l) => l.i === w.id);
          return {
            type: w.type,
            titlePattern: w.title,
            roleRequirement: (w.type === 'scatter'
              ? 'two_measures'
              : w.type === 'line' || w.type === 'area'
                ? 'date_measure'
                : w.type === 'kpi'
                  ? w.yAxis
                    ? 'measure'
                    : 'any'
                  : w.xAxis && w.yAxis
                    ? 'dimension_measure'
                    : 'any') as TemplateRecord['widgetBlueprints'][number]['roleRequirement'],
            palette: w.palette,
            aggregation: w.aggregation,
            w: layoutItem?.w ?? 6,
            h: layoutItem?.h ?? 4,
          };
        });

        const tpl: TemplateRecord = {
          id: createId('tpl'),
          name: name.trim(),
          description: description.trim() || `Saved from "${dashboard.title}"`,
          category: category.trim() || 'Custom Layout',
          isBuiltIn: false,
          createdAt: new Date().toISOString(),
          usageCount: 0,
          widgetBlueprints: blueprints,
        };

        setState((state) => ({
          templates: [tpl, ...state.templates],
        }));
        return tpl;
      },

      incrementUsage: (id) => {
        setState((state) => ({
          templates: state.templates.map((t) =>
            t.id === id ? { ...t, usageCount: t.usageCount + 1 } : t
          ),
        }));
      },

      deleteTemplate: (id) => {
        setState((state) => ({
          templates: state.templates.filter((t) => t.id !== id || t.isBuiltIn),
        }));
      },
    }),
    {
      name: 'dyzora-templates',
      storage: createJSONStorage(() => idbStorage),
    }
  )
);

export async function bootstrapDemoWorkspace(
  buildPayload: () => {
    name: string;
    fileNames: string[];
    fileSizeBytes: number;
    totalRows: number;
    sampleRows: Record<string, unknown>[];
    previewRows: Record<string, unknown>[];
    columnNames: string[];
  },
  runEngine: (params: {
    sampleRows: Record<string, unknown>[];
    totalRows: number;
    columnNames?: string[];
  }) => AnalysisResult
): Promise<void> {
  if (typeof window === 'undefined') return;
  if (window.localStorage.getItem('dv_demo_seeded_v1') === '1') return;

  // Wait briefly for IndexedDB hydration
  await new Promise((r) => setTimeout(r, 120));

  const dsState = useDatasetStore.getState();
  const bdState = useDashboardStore.getState();
  if (dsState.datasets.length > 0 || bdState.dashboards.length > 0) {
    window.localStorage.setItem('dv_demo_seeded_v1', '1');
    return;
  }

  const payload = buildPayload();
  const analysis = runEngine({
    sampleRows: payload.sampleRows,
    totalRows: payload.totalRows,
    columnNames: payload.columnNames,
  });

  const ds = dsState.addDataset({
    name: payload.name,
    fileNames: payload.fileNames,
    fileSizeBytes: payload.fileSizeBytes,
    totalRows: payload.totalRows,
    sampleRows: payload.sampleRows,
    previewRows: payload.previewRows,
    columns: analysis.columns,
    analysis,
  });

  bdState.createDashboardFromAnalysis({
    title: `${payload.name} Dashboard`,
    dataset: ds,
    analysis,
  });

  window.localStorage.setItem('dv_demo_seeded_v1', '1');
}

