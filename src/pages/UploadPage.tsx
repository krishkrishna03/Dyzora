import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  Layers,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useCallback, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { useNavigate } from 'react-router-dom';
import { runAnalysisEngine } from '../analysis/engine';
import { AppShell } from '../components/layout/AppShell';
import { APP_NAME } from '../config/brand';
import { parseDataFiles, ParsedDatasetPayload, ParseProgress } from '../data/dataParser';
import { SAMPLE_DATASETS, SampleDatasetMeta } from '../data/sampleDatasets';
import { useDashboardStore, useDatasetStore } from '../store/store';
import { AnalysisResult } from '../types/analytics';
import { formatBytes } from '../utils/formatters';

export function UploadPage() {
  const navigate = useNavigate();
  const { addDataset } = useDatasetStore();
  const { createDashboardFromAnalysis } = useDashboardStore();

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [parsing, setParsing] = useState(false);
  const [progress, setProgress] = useState<ParseProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [parsedPayload, setParsedPayload] = useState<ParsedDatasetPayload | null>(null);
  const [previewAnalysis, setPreviewAnalysis] = useState<AnalysisResult | null>(null);
  const [datasetTitle, setDatasetTitle] = useState('');

  const runParseAndProfile = async (filesToProcess: File[]) => {
    setErrorMsg(null);
    setParsing(true);
    setProgress({
      fileName: filesToProcess[0]?.name ?? '',
      fileIndex: 1,
      totalFiles: filesToProcess.length,
      rowsProcessed: 0,
      percent: 5,
    });

    try {
      const payload = await parseDataFiles(filesToProcess, (p) => {
        setProgress(p);
      });
      const analysis = runAnalysisEngine({
        sampleRows: payload.sampleRows,
        totalRows: payload.totalRows,
        columnNames: payload.columnNames,
      });
      setParsedPayload(payload);
      setPreviewAnalysis(analysis);
      setDatasetTitle(payload.name);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse uploaded file(s).');
      setParsedPayload(null);
      setPreviewAnalysis(null);
    } finally {
      setParsing(false);
    }
  };

  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      if (acceptedFiles.length === 0) return;
      const merged = [...selectedFiles, ...acceptedFiles];
      setSelectedFiles(merged);
      void runParseAndProfile(merged);
    },
    [selectedFiles]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'text/csv': ['.csv'],
      'text/tab-separated-values': ['.tsv'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls'],
      'application/json': ['.json'],
    },
    multiple: true,
  });

  const handleRemoveFile = (index: number) => {
    const next = selectedFiles.filter((_, idx) => idx !== index);
    setSelectedFiles(next);
    if (next.length === 0) {
      setParsedPayload(null);
      setPreviewAnalysis(null);
      setProgress(null);
    } else {
      void runParseAndProfile(next);
    }
  };

  const handleLoadSample = (sample: SampleDatasetMeta) => {
    setErrorMsg(null);
    setSelectedFiles([]);
    const payload = sample.build();
    const analysis = runAnalysisEngine({
      sampleRows: payload.sampleRows,
      totalRows: payload.totalRows,
      columnNames: payload.columnNames,
    });
    setParsedPayload(payload);
    setPreviewAnalysis(analysis);
    setDatasetTitle(payload.name);
  };

  const handleGenerateDashboard = () => {
    if (!parsedPayload || !previewAnalysis) return;
    const finalName = datasetTitle.trim() || parsedPayload.name;
    const ds = addDataset({
      name: finalName,
      fileNames: parsedPayload.fileNames,
      fileSizeBytes: parsedPayload.fileSizeBytes,
      totalRows: parsedPayload.totalRows,
      sampleRows: parsedPayload.sampleRows,
      previewRows: parsedPayload.previewRows,
      columns: previewAnalysis.columns,
      analysis: previewAnalysis,
    });

    const board = createDashboardFromAnalysis({
      title: `${finalName} Dashboard`,
      dataset: ds,
      analysis: previewAnalysis,
    });

    navigate(`/dashboard/${board.id}`);
  };

  return (
    <AppShell title="Upload Data" breadcrumb={APP_NAME}>
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-8">
        {/* Dropzone + Sample Quick-Pick */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-8">
            <div
              {...getRootProps()}
              className={`h-full dv-glass rounded-2xl p-8 flex flex-col items-center justify-center text-center border-2 border-dashed transition-colors cursor-pointer ${
                isDragActive
                  ? 'border-blue-400 bg-blue-600/15'
                  : 'border-blue-400/25 hover:border-blue-400/55'
              }`}
            >
              <input {...getInputProps()} />
              <div className="w-12 h-12 rounded-xl bg-blue-600/20 border border-blue-400/30 flex items-center justify-center text-white mb-4">
                <UploadCloud className="w-6 h-6" />
              </div>
              <h2 className="font-display text-lg font-semibold text-white">
                {isDragActive
                  ? 'Drop your data files here'
                  : 'Drag & drop CSV, Excel, or JSON files'}
              </h2>
              <p className="text-sm text-white/75 mt-1.5 max-w-md">
                Supports streaming CSV parsing for large files, .xlsx/.xls spreadsheets, JSON arrays, and multi-file merging. Everything stays on your device.
              </p>
              <span className="mt-5 inline-flex items-center px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors">
                Browse Files
              </span>
            </div>
          </div>

          <div className="lg:col-span-4 dv-glass rounded-2xl p-5 flex flex-col justify-between space-y-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-white">
                Or Start With Sample Data
              </h3>
              <p className="text-xs text-white/75 mt-1">
                Preview how {APP_NAME} profiles columns before uploading your own files.
              </p>
            </div>
            <div className="space-y-2">
              {SAMPLE_DATASETS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleLoadSample(s)}
                  className="w-full text-left px-3 py-2.5 rounded-lg bg-[#0D1730] hover:bg-[#132145] border border-blue-400/15 hover:border-blue-400/35 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-white">{s.name}</div>
                  <div className="text-[11px] text-white/75 mt-0.5 font-mono-num">
                    {s.rowCount.toLocaleString()} rows · {s.columnCount} columns
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Selected Files Queue (for multi-file merge) */}
        {selectedFiles.length > 0 && (
          <div className="dv-glass rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-white/80" />
                {selectedFiles.length === 1
                  ? 'Selected File (drop additional files to merge)'
                  : `Merging ${selectedFiles.length} Files Into One Dataset`}
              </span>
              <span className="font-mono-num text-white/75">
                {formatBytes(selectedFiles.reduce((acc, f) => acc + f.size, 0))}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {selectedFiles.map((f, idx) => (
                <div
                  key={`${f.name}-${idx}`}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0B1328] border border-blue-400/15 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileSpreadsheet className="w-4 h-4 text-white/80 shrink-0" />
                    <span className="truncate text-white/90">{f.name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveFile(idx)}
                    aria-label={`Remove ${f.name}`}
                    className="p-1 text-white/70 hover:text-rose-300 shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Progress Bar */}
        {parsing && progress && (
          <div className="dv-glass rounded-xl p-5 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-white font-medium">
                Parsing {progress.fileName} ({progress.fileIndex}/{progress.totalFiles})
              </span>
              <span className="font-mono-num text-white/75">
                {progress.rowsProcessed.toLocaleString()} rows · {progress.percent}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#091022] overflow-hidden">
              <div
                className="h-full bg-blue-500 transition-all duration-150"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
          </div>
        )}

        {/* Error Message */}
        {errorMsg && (
          <div className="rounded-xl bg-rose-950/40 border border-rose-500/40 p-4 flex items-start gap-3 text-sm text-rose-200">
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div>{errorMsg}</div>
          </div>
        )}

        {/* Instant Schema & Preview Table */}
        {parsedPayload && previewAnalysis && !parsing && (
          <div className="space-y-6">
            {/* Summary + Generate Action Bar */}
            <div className="dv-glass rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Schema Profiled Locally</span>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <input
                    type="text"
                    value={datasetTitle}
                    onChange={(e) => setDatasetTitle(e.target.value)}
                    aria-label="Dataset name"
                    className="px-3 py-1.5 rounded-lg bg-[#091124] border border-blue-400/25 text-base font-display font-semibold text-white focus:outline-none focus:border-blue-400/60 max-w-md"
                  />
                  <div className="text-xs text-white/75 font-mono-num">
                    {parsedPayload.totalRows.toLocaleString()} total rows ·{' '}
                    {previewAnalysis.columns.length} columns ·{' '}
                    {previewAnalysis.quality.completenessPercent}% complete
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleGenerateDashboard}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Generate Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* Detected Schema Grid */}
            <div className="dv-glass rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-white">
                  Detected Column Schema
                </h3>
                <span className="text-xs text-white/75 font-mono-num">
                  {previewAnalysis.measures.length} measures · {previewAnalysis.dimensions.length} dimensions · {previewAnalysis.dateColumns.length} date
                </span>
              </div>

              <div className="overflow-x-auto rounded-lg border border-blue-400/14">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#091124] border-b border-blue-400/16 text-white/85">
                    <tr>
                      <th className="px-3.5 py-2.5 font-medium">Column</th>
                      <th className="px-3.5 py-2.5 font-medium">Detected Type</th>
                      <th className="px-3.5 py-2.5 font-medium">Role</th>
                      <th className="px-3.5 py-2.5 font-medium text-right">Unique</th>
                      <th className="px-3.5 py-2.5 font-medium text-right">Missing</th>
                      <th className="px-3.5 py-2.5 font-medium">Sample Values</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-400/10">
                    {previewAnalysis.columns.map((col) => (
                      <tr key={col.name} className="hover:bg-blue-500/6">
                        <td className="px-3.5 py-2.5 font-medium text-white whitespace-nowrap">
                          {col.name}
                        </td>
                        <td className="px-3.5 py-2.5 text-emerald-300 capitalize whitespace-nowrap">
                          {col.type}
                        </td>
                        <td className="px-3.5 py-2.5 text-white/85 capitalize whitespace-nowrap">
                          {col.role}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono-num text-right text-white/85 whitespace-nowrap">
                          {col.uniqueCount.toLocaleString()}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono-num text-right text-white/85 whitespace-nowrap">
                          {col.nullPercent}%
                        </td>
                        <td className="px-3.5 py-2.5 text-white/75 max-w-xs truncate">
                          {col.sampleValues.join(', ') || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 50-row Data Preview */}
            <div className="dv-glass rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-white">
                  Data Preview
                </h3>
                <span className="text-xs text-white/75 font-mono-num">
                  Showing {parsedPayload.previewRows.length} of {parsedPayload.totalRows.toLocaleString()} rows
                </span>
              </div>

              <div className="max-h-80 overflow-auto rounded-lg border border-blue-400/14">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-[#091124] border-b border-blue-400/16 text-white/85">
                    <tr>
                      {parsedPayload.columnNames.slice(0, 12).map((col) => (
                        <th key={col} className="px-3 py-2 font-medium whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-400/10">
                    {parsedPayload.previewRows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-blue-500/6">
                        {parsedPayload.columnNames.slice(0, 12).map((col) => (
                          <td
                            key={col}
                            className="px-3 py-2 text-white/85 whitespace-nowrap max-w-[180px] truncate"
                          >
                            {row?.[col] === null || row?.[col] === undefined || row?.[col] === ''
                              ? '—'
                              : String(row[col])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
