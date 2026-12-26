import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { runAnalysisEngine } from '../../analysis/engine';
import { coerceEditedValue, useDatasetStore } from '../../store/store';
import { DataRow, DatasetRecord } from '../../types/analytics';

interface DataEditModalProps {
  dataset: DatasetRecord;
  onClose: () => void;
  onSaved?: (editedCellCount: number) => void;
}

const PAGE_SIZE = 25;

function makeEditKey(rowIndex: number, colName: string): string {
  return `${rowIndex}:::${colName}`;
}

export function DataEditModal({ dataset, onClose, onSaved }: DataEditModalProps) {
  const applyDatasetEditsAndAnalysis = useDatasetStore(
    (s) => s.applyDatasetEditsAndAnalysis
  );

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [sortConfig, setSortConfig] = useState<{
    col: string;
    dir: 'asc' | 'desc';
  } | null>(null);

  // Staged cell edits keyed by `${originalRowIndex}:::${columnName}`
  const [pendingEdits, setPendingEdits] = useState<Record<string, string>>({});
  const pendingEditsRef = useRef<Record<string, string>>({});
  const [activeCell, setActiveCell] = useState<{
    rowIndex: number;
    col: string;
    value: string;
  } | null>(null);

  const columns = dataset.columns;
  const colNames = useMemo(() => columns.map((c) => c.name), [columns]);
  const colRoleMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of columns) map[c.name] = c.role;
    return map;
  }, [columns]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !activeCell) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeCell, onClose]);

  const getEffectiveDisplayValue = (
    row: DataRow,
    rowIndex: number,
    colName: string
  ): string => {
    const key = makeEditKey(rowIndex, colName);
    if (Object.prototype.hasOwnProperty.call(pendingEdits, key)) {
      return pendingEdits[key];
    }
    const raw = row?.[colName];
    return raw === null || raw === undefined ? '' : String(raw);
  };

  const indexedRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = dataset.sampleRows.map((row, originalIndex) => ({
      row,
      originalIndex,
    }));

    if (q) {
      list = list.filter(({ row, originalIndex }) =>
        colNames.some((c) => {
          const key = makeEditKey(originalIndex, c);
          const val = Object.prototype.hasOwnProperty.call(pendingEdits, key)
            ? pendingEdits[key]
            : row?.[c];
          return String(val ?? '').toLowerCase().includes(q);
        })
      );
    }

    if (sortConfig) {
      const { col, dir } = sortConfig;
      list = [...list].sort((a, b) => {
        const keyA = makeEditKey(a.originalIndex, col);
        const keyB = makeEditKey(b.originalIndex, col);
        const av = Object.prototype.hasOwnProperty.call(pendingEdits, keyA)
          ? pendingEdits[keyA]
          : a.row?.[col];
        const bv = Object.prototype.hasOwnProperty.call(pendingEdits, keyB)
          ? pendingEdits[keyB]
          : b.row?.[col];

        const strA = av === null || av === undefined ? '' : String(av);
        const strB = bv === null || bv === undefined ? '' : String(bv);
        const an = Number(strA.replace(/[,$€£¥%\s]/g, ''));
        const bn = Number(strB.replace(/[,$€£¥%\s]/g, ''));

        if (!Number.isNaN(an) && !Number.isNaN(bn) && strA !== '' && strB !== '') {
          return dir === 'asc' ? an - bn : bn - an;
        }
        return dir === 'asc'
          ? strA.localeCompare(strB)
          : strB.localeCompare(strA);
      });
    }

    return list;
  }, [dataset.sampleRows, search, colNames, sortConfig, pendingEdits]);

  const totalPages = Math.max(1, Math.ceil(indexedRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageRows = indexedRows.slice(
    safePage * PAGE_SIZE,
    (safePage + 1) * PAGE_SIZE
  );

  const pendingEditCount = Object.keys(pendingEdits).length;

  const toggleSort = (colName: string) => {
    setSortConfig((prev) => {
      if (!prev || prev.col !== colName) {
        return { col: colName, dir: 'asc' };
      }
      if (prev.dir === 'asc') {
        return { col: colName, dir: 'desc' };
      }
      return null;
    });
  };

  const commitActiveCell = () => {
    if (!activeCell) return;
    const { rowIndex, col, value } = activeCell;
    const originalRaw = dataset.sampleRows[rowIndex]?.[col];
    const originalStr =
      originalRaw === null || originalRaw === undefined ? '' : String(originalRaw);
    const key = makeEditKey(rowIndex, col);

    const next = { ...pendingEditsRef.current };
    if (value === originalStr) {
      delete next[key];
    } else {
      next[key] = value;
    }
    pendingEditsRef.current = next;
    setPendingEdits(next);
    setActiveCell(null);
  };

  const handleSaveAndReanalyze = () => {
    // Merge any active open cell before saving using synchronous ref so onBlur->onClick never drops an edit
    const mergedEdits = { ...pendingEditsRef.current };
    if (activeCell) {
      const originalRaw = dataset.sampleRows[activeCell.rowIndex]?.[activeCell.col];
      const originalStr =
        originalRaw === null || originalRaw === undefined ? '' : String(originalRaw);
      const key = makeEditKey(activeCell.rowIndex, activeCell.col);
      if (activeCell.value === originalStr) {
        delete mergedEdits[key];
      } else {
        mergedEdits[key] = activeCell.value;
      }
      setActiveCell(null);
    }

    const editEntries = Object.entries(mergedEdits);
    const nextSampleRows: DataRow[] = dataset.sampleRows.map((row) => ({ ...row }));
    for (const [key, rawVal] of editEntries) {
      const sepIdx = key.indexOf(':::');
      if (sepIdx < 0) continue;
      const rowIndex = Number(key.slice(0, sepIdx));
      const colName = key.slice(sepIdx + 3);
      if (
        Number.isInteger(rowIndex) &&
        rowIndex >= 0 &&
        rowIndex < nextSampleRows.length
      ) {
        nextSampleRows[rowIndex][colName] = coerceEditedValue(
          rawVal,
          colRoleMap[colName]
        );
      }
    }

    const nextAnalysis = runAnalysisEngine({
      sampleRows: nextSampleRows,
      totalRows: dataset.totalRows,
      columnNames: colNames,
    });

    applyDatasetEditsAndAnalysis(dataset.id, nextSampleRows, nextAnalysis);
    onSaved?.(editEntries.length);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !activeCell) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="data-edit-modal-title"
        className="w-full max-w-6xl h-[88vh] flex flex-col rounded-2xl bg-[#091124] border border-blue-400/25 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-blue-400/15 flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2
              id="data-edit-modal-title"
              className="font-display text-lg font-semibold text-white truncate"
            >
              Dataset Table Editor · {dataset.name}
            </h2>
            <p className="text-xs text-white/75 mt-0.5">
              Click any column header to sort or click any cell to edit. Saving triggers full dataset re-analysis across all charts and insights.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="relative w-56 sm:w-64">
              <Search className="w-4 h-4 text-white/65 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                }}
                placeholder="Filter rows..."
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg bg-[#060B18] border border-blue-400/20 text-white placeholder:text-white/45 focus:outline-none focus:border-blue-400/60"
              />
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close data edit modal"
              className="p-2 rounded-lg text-white/75 hover:text-white hover:bg-blue-500/15 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sortable, Editable Table */}
        <div className="flex-1 min-h-0 overflow-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-[#0A1328] border-b border-blue-400/20 text-white/85">
              <tr>
                <th className="px-3 py-2.5 font-mono-num text-[11px] text-white/55 w-12">
                  #
                </th>
                {columns.map((col) => {
                  const isSorted = sortConfig?.col === col.name;
                  return (
                    <th
                      key={col.name}
                      onClick={() => toggleSort(col.name)}
                      className="px-3 py-2.5 font-medium whitespace-nowrap cursor-pointer hover:text-white select-none"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <span>{col.name}</span>
                        {isSorted && sortConfig?.dir === 'asc' ? (
                          <ArrowUp className="w-3.5 h-3.5 text-emerald-300" />
                        ) : isSorted && sortConfig?.dir === 'desc' ? (
                          <ArrowDown className="w-3.5 h-3.5 text-emerald-300" />
                        ) : (
                          <ArrowUpDown className="w-3 h-3 opacity-45" />
                        )}
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-400/10">
              {pageRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length + 1}
                    className="px-4 py-12 text-center text-white/75"
                  >
                    No records match your search filter.
                  </td>
                </tr>
              ) : (
                pageRows.map(({ row, originalIndex }) => (
                  <tr
                    key={originalIndex}
                    className="hover:bg-blue-500/6 transition-colors"
                  >
                    <td className="px-3 py-2 font-mono-num text-[11px] text-white/55">
                      {originalIndex + 1}
                    </td>
                    {columns.map((col) => {
                      const editKey = makeEditKey(originalIndex, col.name);
                      const isModified = Object.prototype.hasOwnProperty.call(
                        pendingEdits,
                        editKey
                      );
                      const displayVal = getEffectiveDisplayValue(
                        row,
                        originalIndex,
                        col.name
                      );
                      const isEditing =
                        activeCell?.rowIndex === originalIndex &&
                        activeCell?.col === col.name;
                      const isMeasure = col.role === 'measure';

                      return (
                        <td
                          key={col.name}
                          onClick={() => {
                            if (!isEditing) {
                              setActiveCell({
                                rowIndex: originalIndex,
                                col: col.name,
                                value: displayVal,
                              });
                            }
                          }}
                          title="Click to edit cell"
                          className={`px-2 py-1.5 whitespace-nowrap max-w-[220px] cursor-text transition-colors ${
                            isEditing
                              ? 'bg-blue-600/20'
                              : isModified
                                ? 'bg-blue-500/15 ring-1 ring-inset ring-blue-400/45'
                                : 'hover:bg-blue-500/10'
                          }`}
                        >
                          {isEditing ? (
                            <input
                              type="text"
                              value={activeCell.value}
                              onChange={(e) =>
                                setActiveCell({
                                  ...activeCell,
                                  value: e.target.value,
                                })
                              }
                              onBlur={commitActiveCell}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitActiveCell();
                                if (e.key === 'Escape') setActiveCell(null);
                              }}
                              autoFocus
                              className={`w-full min-w-[90px] px-1.5 py-0.5 rounded bg-[#060B18] border border-blue-400 text-xs text-white focus:outline-none ${
                                isMeasure ? 'font-mono-num text-right' : ''
                              }`}
                            />
                          ) : (
                            <div
                              className={`px-1.5 py-0.5 truncate ${
                                isMeasure
                                  ? 'font-mono-num text-right text-white'
                                  : 'text-white/90'
                              }`}
                            >
                              {displayVal === '' ? (
                                <span className="text-white/45">—</span>
                              ) : (
                                displayVal
                              )}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Footer: Pagination + Save & Re-Analyze */}
        <div className="px-6 py-3.5 border-t border-blue-400/15 bg-[#070D1D] flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div className="flex flex-wrap items-center gap-3 text-xs text-white/75">
            <span className="font-mono-num">
              Showing {indexedRows.length === 0 ? 0 : safePage * PAGE_SIZE + 1}–
              {Math.min((safePage + 1) * PAGE_SIZE, indexedRows.length)} of{' '}
              {indexedRows.length.toLocaleString()} records
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                aria-label="Previous page"
                className="p-1.5 rounded-lg bg-[#0C152B] border border-blue-400/20 text-white/85 hover:text-white disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono-num text-white px-1">
                Page {safePage + 1} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                aria-label="Next page"
                className="p-1.5 rounded-lg bg-[#0C152B] border border-blue-400/20 text-white/85 hover:text-white disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {pendingEditCount > 0 && (
              <>
                <span className="text-xs text-amber-300 font-mono-num">
                  {pendingEditCount} {pendingEditCount === 1 ? 'cell edit' : 'cell edits'} staged
                </span>
                <button
                  type="button"
                  onClick={() => {
                    pendingEditsRef.current = {};
                    setPendingEdits({});
                    setActiveCell(null);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs text-white/80 hover:text-white hover:bg-blue-500/10 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-white/80 hover:text-white hover:bg-blue-500/10 transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handleSaveAndReanalyze}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>
                {pendingEditCount > 0
                  ? `Save (${pendingEditCount}) & Re-Analyze`
                  : 'Save & Re-Analyze'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
