import { ArrowRight, BarChart3, Database, FileSpreadsheet, Layers, Lock, Upload } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { runAnalysisEngine } from '../analysis/engine';
import { AppShell } from '../components/layout/AppShell';
import { APP_NAME, APP_VERSION_NAME } from '../config/brand';
import { SAMPLE_DATASETS, SampleDatasetMeta } from '../data/sampleDatasets';
import { useDashboardStore, useDatasetStore } from '../store/store';
import { formatDateShort } from '../utils/formatters';

export function LandingPage() {
  const navigate = useNavigate();
  const { datasets, addDataset } = useDatasetStore();
  const { dashboards, createDashboardFromAnalysis } = useDashboardStore();
  const [launchingId, setLaunchingId] = useState<string | null>(null);

  const handleLaunchSample = (sample: SampleDatasetMeta) => {
    setLaunchingId(sample.id);
    setTimeout(() => {
      const payload = sample.build();
      const analysis = runAnalysisEngine({
        sampleRows: payload.sampleRows,
        totalRows: payload.totalRows,
        columnNames: payload.columnNames,
      });
      const ds = addDataset({
        name: payload.name,
        fileNames: payload.fileNames,
        fileSizeBytes: payload.fileSizeBytes,
        totalRows: payload.totalRows,
        sampleRows: payload.sampleRows,
        previewRows: payload.previewRows,
        columns: analysis.columns,
        analysis,
      });
      const board = createDashboardFromAnalysis({
        title: `${payload.name} Dashboard`,
        dataset: ds,
        analysis,
      });
      setLaunchingId(null);
      navigate(`/dashboard/${board.id}`);
    }, 40);
  };

  return (
    <AppShell title="Workspace" breadcrumb={APP_NAME}>
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 sm:py-12 space-y-12">
        {/* Hero Section */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="dv-glass rounded-2xl p-6 sm:p-10 relative overflow-hidden"
        >
          <div className="max-w-3xl space-y-5">
            <p className="text-xs font-medium text-emerald-300">
              {APP_NAME} {APP_VERSION_NAME} · 100% Browser-Based BI Studio · No Backend, Database, or API Keys
            </p>
            <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.12]">
              Turn raw spreadsheets and JSON into interactive dashboards in seconds
            </h2>
            <p className="text-base sm:text-lg text-white/85 leading-relaxed max-w-2xl">
              Drop any CSV, Excel, or JSON file. {APP_NAME} profiles every column, checks data quality, computes correlations and time series locally in your browser, and builds an editable dashboard with written insights and multi-page PDF reports.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate('/upload')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-4 h-4" />
                <span>Upload Dataset</span>
              </button>

              {dashboards.length > 0 && (
                <button
                  type="button"
                  onClick={() => navigate(`/dashboard/${dashboards[0].id}`)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0E1933] hover:bg-[#142347] border border-blue-400/25 text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Open Latest Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Key capability summary strip */}
          <div className="mt-8 pt-6 border-t border-blue-400/14 grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div className="flex items-start gap-3">
              <Lock className="w-4 h-4 text-white/90 mt-0.5 shrink-0" />
              <div>
                <div className="text-sm font-semibold text-white">Private by Architecture</div>
                <p className="text-xs text-white/75 mt-0.5 leading-relaxed">
                  Files are streamed and analyzed inside your browser tab; data stays in local IndexedDB.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <BarChart3 className="w-4 h-4 text-amber-300 mt-0.5 shrink-0" />
              <div>
                <div className="text-sm font-semibold text-white">8-Stage Profiling Pipeline</div>
                <p className="text-xs text-white/75 mt-0.5 leading-relaxed">
                  Automatic role classification, Pearson correlations, outlier fences, and time-series binning.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Layers className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
              <div>
                <div className="text-sm font-semibold text-white">Live Slicers & PDF Export</div>
                <p className="text-xs text-white/75 mt-0.5 leading-relaxed">
                  Rearrange widgets on a responsive grid, filter dynamically, and export PNG or PDF reports.
                </p>
              </div>
            </div>
          </div>
        </motion.section>

        {/* Try Instant Sample Datasets */}
        <section className="space-y-4">
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <h3 className="font-display text-xl font-semibold text-white">
                Try a Sample Dataset
              </h3>
              <p className="text-sm text-white/75 mt-0.5">
                Launch a pre-generated dataset in one click to inspect the analysis engine and editor.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {SAMPLE_DATASETS.map((sample) => {
              const isLoading = launchingId === sample.id;
              return (
                <div
                  key={sample.id}
                  className="dv-glass-interactive rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="text-xs text-white/75">
                      <span>{sample.category}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-mono-num">{sample.rowCount.toLocaleString()} rows</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-mono-num">{sample.columnCount} cols</span>
                    </div>
                    <h4 className="font-display text-base font-semibold text-white">
                      {sample.name}
                    </h4>
                    <p className="text-xs text-white/75 leading-relaxed">
                      {sample.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={Boolean(launchingId)}
                    onClick={() => handleLaunchSample(sample)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-blue-600/18 hover:bg-blue-600/30 border border-blue-400/25 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>{isLoading ? 'Analyzing...' : 'Analyze & Build Dashboard'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Recent Workspaces */}
        {(dashboards.length > 0 || datasets.length > 0) && (
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="dv-glass rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-white">
                  Saved Dashboards
                </h3>
                <button
                  type="button"
                  onClick={() => navigate('/dashboards')}
                  className="text-xs font-medium text-white/80 hover:text-white cursor-pointer"
                >
                  View all
                </button>
              </div>
              {dashboards.length === 0 ? (
                <p className="text-xs text-white/60">No dashboards created yet.</p>
              ) : (
                <div className="divide-y divide-blue-400/10">
                  {dashboards.slice(0, 4).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => navigate(`/dashboard/${b.id}`)}
                      className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-blue-500/5 px-2 -mx-2 rounded-lg transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-white truncate">
                          {b.title}
                        </div>
                        <div className="text-xs text-white/75 mt-0.5">
                          <span>{b.datasetName}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="font-mono-num">{b.widgets.length} widgets</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{formatDateShort(b.updatedAt)}</span>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-white/60 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="dv-glass rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-white">
                  Uploaded Datasets
                </h3>
                <button
                  type="button"
                  onClick={() => navigate('/datasets')}
                  className="text-xs font-medium text-white/80 hover:text-white cursor-pointer"
                >
                  View all
                </button>
              </div>
              {datasets.length === 0 ? (
                <p className="text-xs text-white/60">No datasets stored yet.</p>
              ) : (
                <div className="divide-y divide-blue-400/10">
                  {datasets.slice(0, 4).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => navigate('/datasets')}
                      className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-blue-500/5 px-2 -mx-2 rounded-lg transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Database className="w-4 h-4 text-white/80 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-white truncate">
                            {d.name}
                          </div>
                          <div className="text-xs text-white/75 mt-0.5">
                            <span className="font-mono-num">{d.totalRows.toLocaleString()} rows</span>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span className="font-mono-num">{d.columns.length} cols</span>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span>{formatDateShort(d.uploadedAt)}</span>
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-white/60 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}
