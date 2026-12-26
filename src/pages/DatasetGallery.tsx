import { BarChart3, Database, Eye, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { runAnalysisEngine } from '../analysis/engine';
import { LiveDataEditor } from '../components/dashboard/LiveDataEditor';
import { AppShell } from '../components/layout/AppShell';
import { useDashboardStore, useDatasetStore } from '../store/store';
import { DatasetRecord } from '../types/analytics';
import { formatBytes, formatDateShort } from '../utils/formatters';

export function DatasetGallery() {
  const navigate = useNavigate();
  const {
    datasets,
    updateDatasetAnalysis,
    updateDatasetCell,
    updateDatasetRow,
    addDatasetRow,
    deleteDatasetRow,
    removeDataset,
  } = useDatasetStore();
  const { createDashboardFromAnalysis } = useDashboardStore();

  const [search, setSearch] = useState('');
  const [inspectingId, setInspectingId] = useState<string | null>(null);
  const [modalTab, setModalTab] = useState<'schema' | 'records'>('records');

  const inspecting = useMemo(
    () => datasets.find((d) => d.id === inspectingId) ?? null,
    [datasets, inspectingId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return datasets;
    return datasets.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.fileNames.some((fn) => fn.toLowerCase().includes(q))
    );
  }, [datasets, search]);

  const handleReanalyzeAndOpen = (dataset: DatasetRecord) => {
    const freshAnalysis = runAnalysisEngine({
      sampleRows: dataset.sampleRows,
      totalRows: dataset.totalRows,
      columnNames: dataset.columns.map((c) => c.name),
    });
    updateDatasetAnalysis(dataset.id, freshAnalysis);
    const board = createDashboardFromAnalysis({
      title: `${dataset.name} Dashboard`,
      dataset: { ...dataset, analysis: freshAnalysis },
      analysis: freshAnalysis,
    });
    navigate(`/dashboard/${board.id}`);
  };

  return (
    <AppShell
      title="Dataset Gallery"
      breadcrumb="Library"
      searchQuery={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search datasets..."
      primaryActionLabel="Upload Dataset"
      onPrimaryAction={() => navigate('/upload')}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        {datasets.length === 0 ? (
          <div className="dv-glass rounded-2xl p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-blue-600/20 border border-blue-400/30 text-white flex items-center justify-center mx-auto">
              <Database className="w-6 h-6" />
            </div>
            <h2 className="font-display text-xl font-semibold text-white">
              No Uploaded Datasets
            </h2>
            <p className="text-sm text-white/75 max-w-md mx-auto">
              Uploaded CSV, Excel, and JSON files are stored locally in IndexedDB for instant re-analysis.
            </p>
            <button
              type="button"
              onClick={() => navigate('/upload')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Upload Data</span>
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="dv-glass rounded-xl p-8 text-center text-sm text-white/75">
            No datasets match "{search}".
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((ds) => (
              <div
                key={ds.id}
                className="dv-glass-interactive rounded-xl p-5 flex flex-col justify-between gap-5"
              >
                <div className="space-y-2.5">
                  <div className="text-xs text-white/75 font-mono-num">
                    <span>{ds.totalRows.toLocaleString()} rows</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>{ds.columns.length} cols</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>{formatBytes(ds.fileSizeBytes)}</span>
                  </div>

                  <h3 className="font-display text-base font-semibold text-white truncate">
                    {ds.name}
                  </h3>

                  <div className="text-xs text-white/75 truncate">
                    {ds.fileNames.join(', ')}
                  </div>

                  <div className="text-xs text-white/75">
                    <span>Completeness {ds.analysis.quality.completenessPercent}%</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>Uploaded {formatDateShort(ds.uploadedAt)}</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-blue-400/12 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setInspectingId(ds.id);
                        setModalTab('records');
                      }}
                      title="Live edit records"
                      aria-label={`Live edit records for ${ds.name}`}
                      className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-blue-500/15 transition-colors cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setInspectingId(ds.id);
                        setModalTab('schema');
                      }}
                      title="Inspect schema"
                      aria-label={`Inspect schema for ${ds.name}`}
                      className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-blue-500/15 transition-colors cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeDataset(ds.id)}
                      aria-label={`Delete ${ds.name}`}
                      className="p-1.5 rounded-lg text-white/75 hover:text-rose-300 hover:bg-rose-500/15 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleReanalyzeAndOpen(ds)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/35 border border-blue-400/30 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>Build Dashboard</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Schema & Live Record Editor Modal */}
      {inspecting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl bg-[#091124] border border-blue-400/25 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-blue-400/15 flex flex-wrap items-center justify-between gap-4 shrink-0">
              <div>
                <h3 className="font-display text-lg font-semibold text-white">
                  {inspecting.name}
                </h3>
                <p className="text-xs text-white/75 font-mono-num mt-0.5">
                  {inspecting.totalRows.toLocaleString()} rows · {inspecting.columns.length} columns
                </p>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1 p-1 rounded-lg bg-[#060B18] border border-blue-400/18">
                  <button
                    type="button"
                    onClick={() => setModalTab('records')}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      modalTab === 'records'
                        ? 'bg-blue-600/30 text-white'
                        : 'text-white/75 hover:text-white'
                    }`}
                  >
                    Live Record Editor
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalTab('schema')}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      modalTab === 'schema'
                        ? 'bg-blue-600/30 text-white'
                        : 'text-white/75 hover:text-white'
                    }`}
                  >
                    Schema Profile
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setInspectingId(null)}
                  className="p-2 rounded-lg text-white/75 hover:text-white hover:bg-blue-500/15 cursor-pointer"
                  aria-label="Close modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-6">
              {modalTab === 'records' ? (
                <LiveDataEditor
                  datasetName={inspecting.name}
                  sampleRows={inspecting.sampleRows}
                  totalRows={inspecting.totalRows}
                  columns={inspecting.columns}
                  onUpdateCell={(rowIndex, col, val) =>
                    updateDatasetCell(inspecting.id, rowIndex, col, val)
                  }
                  onSaveRow={(rowIndex, updatedValues) =>
                    updateDatasetRow(inspecting.id, rowIndex, updatedValues)
                  }
                  onAddRow={(newRow) => addDatasetRow(inspecting.id, newRow)}
                  onDeleteRow={(rowIndex) => deleteDatasetRow(inspecting.id, rowIndex)}
                />
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="border-b border-blue-400/18 text-white/85">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Column</th>
                      <th className="py-2 pr-4 font-medium">Type</th>
                      <th className="py-2 pr-4 font-medium">Role</th>
                      <th className="py-2 pr-4 font-medium text-right">Unique</th>
                      <th className="py-2 font-medium text-right">Missing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-400/10">
                    {inspecting.columns.map((c) => (
                      <tr key={c.name}>
                        <td className="py-2.5 pr-4 font-medium text-white">{c.name}</td>
                        <td className="py-2.5 pr-4 text-emerald-300 capitalize">{c.type}</td>
                        <td className="py-2.5 pr-4 text-white/85 capitalize">{c.role}</td>
                        <td className="py-2.5 pr-4 font-mono-num text-right text-white/85">
                          {c.uniqueCount.toLocaleString()}
                        </td>
                        <td className="py-2.5 font-mono-num text-right text-white/85">
                          {c.nullPercent}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
