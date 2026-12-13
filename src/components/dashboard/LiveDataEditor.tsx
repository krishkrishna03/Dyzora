import {
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ColumnProfile, DataRow } from '../../types/analytics';
import { RowRecordModal } from './RowRecordModal';

interface LiveDataEditorProps {
  datasetName: string;
  sampleRows: DataRow[];
  totalRows: number;
  columns: ColumnProfile[];
  onUpdateCell: (rowIndex: number, column: string, value: string) => void;
  onSaveRow?: (rowIndex: number, updatedValues: Record<string, string>) => void;
  onAddRow: (newRow: DataRow) => void;
  onDeleteRow: (rowIndex: number) => void;
}

const PAGE_SIZE = 25;

export function LiveDataEditor({
  datasetName,
  sampleRows,
  totalRows,
  columns,
  onUpdateCell,
  onSaveRow,
  onAddRow,
  onDeleteRow,
}: LiveDataEditorProps) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [sortConfig, setSortConfig] = useState<{ col: string; dir: 'asc' | 'desc' } | null>(null);
  const [editMode, setEditMode] = useState<'modal' | 'inline'>('modal');
  const [modalRowIndex, setModalRowIndex] = useState<number | null>(null);

  const [editingCell, setEditingCell] = useState<{
    rowIndex: number;
    col: string;
    value: string;
  } | null>(null);

  const [addingRow, setAddingRow] = useState(false);
  const [draftNewRow, setDraftNewRow] = useState<Record<string, string>>({});
  const [lastUpdatedMsg, setLastUpdatedMsg] = useState<string | null>(null);

  const colNames = useMemo(() => columns.map((c) => c.name), [columns]);

  // Keep original sampleRows index paired with each row so edits always target the exact record
  const indexedRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = sampleRows.map((row, index) => ({ row, index }));

    if (q) {
      list = list.filter(({ row }) =>
        colNames.some((c) => String(row?.[c] ?? '').toLowerCase().includes(q))
      );
    }

    if (sortConfig) {
      const { col, dir } = sortConfig;
      list = [...list].sort((a, b) => {
        const av = a.row?.[col];
        const bv = b.row?.[col];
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

    return list;
  }, [sampleRows, search, colNames, sortConfig]);

  const totalPages = Math.max(1, Math.ceil(indexedRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageRows = indexedRows.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const notifySynced = (msg: string) => {
    setLastUpdatedMsg(msg);
    setTimeout(() => setLastUpdatedMsg(null), 2600);
  };

  const commitCellEdit = () => {
    if (!editingCell) return;
    const original = sampleRows[editingCell.rowIndex]?.[editingCell.col];
    const originalStr = original === null || original === undefined ? '' : String(original);
    if (editingCell.value !== originalStr) {
      onUpdateCell(editingCell.rowIndex, editingCell.col, editingCell.value);
      notifySynced(`Updated "${editingCell.col}" and recalculated dashboard metrics`);
    }
    setEditingCell(null);
  };

  const startAddRecord = () => {
    const defaults: Record<string, string> = {};
    const today = new Date().toISOString().split('T')[0];
    for (const c of columns) {
      if (c.role === 'date') defaults[c.name] = today;
      else if (c.role === 'identifier') defaults[c.name] = `NEW-${Math.floor(1000 + Math.random() * 9000)}`;
      else if (c.sampleValues[0]) defaults[c.name] = c.sampleValues[0];
      else defaults[c.name] = '';
    }
    setDraftNewRow(defaults);
    setAddingRow(true);
  };

  const commitAddRecord = () => {
    onAddRow(draftNewRow);
    setAddingRow(false);
    setPage(0);
    notifySynced('Added new record and recalculated all dashboard KPIs & charts');
  };

  return (
    <div className="space-y-4 pb-10">
      {/* Header & Actions */}
      <div className="dv-glass rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">
            Live Dataset Record Editor
          </h2>
          <p className="text-xs text-white/75 mt-0.5">
            {editMode === 'modal'
              ? 'Click any row to open the record modal, edit cell values, and re-analyze all charts and insights.'
              : 'Click any cell to edit inline, add new records, or delete rows. All dashboard metrics update automatically.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#091124] border border-blue-400/20 text-xs">
            <button
              type="button"
              onClick={() => {
                setEditingCell(null);
                setEditMode('modal');
              }}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                editMode === 'modal'
                  ? 'bg-blue-600/30 text-white'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              Row Modal
            </button>
            <button
              type="button"
              onClick={() => setEditMode('inline')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                editMode === 'inline'
                  ? 'bg-blue-600/30 text-white'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              Inline Cells
            </button>
          </div>

          <div className="relative w-56 sm:w-64">
            <Search className="w-4 h-4 text-white/65 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              placeholder="Search records..."
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg bg-[#091124] border border-blue-400/20 text-white placeholder:text-white/45 focus:outline-none focus:border-blue-400/60"
            />
          </div>

          <button
            type="button"
            onClick={startAddRecord}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Record</span>
          </button>
        </div>
      </div>

      {lastUpdatedMsg && (
        <div className="rounded-lg bg-emerald-950/60 border border-emerald-500/40 px-4 py-2 text-xs text-emerald-200 flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{lastUpdatedMsg}</span>
        </div>
      )}

      {/* Add Record Drawer / Card */}
      {addingRow && (
        <div className="dv-glass rounded-xl p-5 border border-blue-400/40 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-white">
              New Record for {datasetName}
            </h3>
            <button
              type="button"
              onClick={() => setAddingRow(false)}
              className="p-1 text-white/75 hover:text-white cursor-pointer"
              aria-label="Cancel adding record"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {columns.map((col) => (
              <div key={col.name}>
                <label className="block text-[11px] font-medium text-white/85 mb-1 truncate">
                  {col.name} <span className="text-white/55">({col.type})</span>
                </label>
                <input
                  type={col.role === 'date' ? 'date' : 'text'}
                  value={draftNewRow[col.name] ?? ''}
                  onChange={(e) =>
                    setDraftNewRow((prev) => ({ ...prev, [col.name]: e.target.value }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#081024] border border-blue-400/20 text-xs text-white focus:outline-none focus:border-blue-400/60 [color-scheme:dark]"
                />
              </div>
            ))}
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setAddingRow(false)}
              className="px-3.5 py-1.5 rounded-lg text-xs text-white/80 hover:text-white hover:bg-blue-500/10 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={commitAddRecord}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
            >
              Insert & Update Dashboard
            </button>
          </div>
        </div>
      )}

      {/* Editable Spreadsheet Table */}
      <div className="dv-glass rounded-xl overflow-hidden">
        <div className="overflow-x-auto max-h-[580px]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-[#091124] border-b border-blue-400/20 text-white/85">
              <tr>
                <th className="px-3 py-2.5 font-mono-num text-[11px] text-white/55 w-12">
                  #
                </th>
                {columns.map((col) => (
                  <th
                    key={col.name}
                    onClick={() =>
                      setSortConfig((prev) =>
                        prev?.col === col.name
                          ? { col: col.name, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
                          : { col: col.name, dir: 'desc' }
                      )
                    }
                    className="px-3 py-2.5 font-medium whitespace-nowrap cursor-pointer hover:text-white select-none"
                  >
                    <span className="inline-flex items-center gap-1">
                      <span>{col.name}</span>
                      <ArrowUpDown className="w-3 h-3 opacity-45" />
                    </span>
                  </th>
                ))}
                <th className="px-3 py-2.5 text-right w-20 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-400/10">
              {pageRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length + 2}
                    className="px-4 py-10 text-center text-white/75"
                  >
                    No records match your search.
                  </td>
                </tr>
              ) : (
                pageRows.map(({ row, index }) => (
                  <tr
                    key={index}
                    onClick={() => {
                      if (editMode === 'modal') {
                        setModalRowIndex(index);
                      }
                    }}
                    title={editMode === 'modal' ? 'Click row to open record editor modal' : undefined}
                    className={`transition-colors group ${
                      editMode === 'modal'
                        ? 'hover:bg-blue-500/12 cursor-pointer'
                        : 'hover:bg-blue-500/6'
                    }`}
                  >
                    <td className="px-3 py-2 font-mono-num text-[11px] text-white/55">
                      {index + 1}
                    </td>
                    {columns.map((col) => {
                      const val = row?.[col.name];
                      const displayVal =
                        val === null || val === undefined ? '' : String(val);
                      const isEditing =
                        editMode === 'inline' &&
                        editingCell?.rowIndex === index &&
                        editingCell?.col === col.name;
                      const isNum = col.role === 'measure';

                      return (
                        <td
                          key={col.name}
                          onClick={() => {
                            if (editMode === 'inline' && !isEditing) {
                              setEditingCell({
                                rowIndex: index,
                                col: col.name,
                                value: displayVal,
                              });
                            }
                          }}
                          title={
                            editMode === 'inline'
                              ? 'Click to edit cell'
                              : 'Click row to edit in modal'
                          }
                          className={`px-2 py-1.5 whitespace-nowrap max-w-[220px] ${
                            editMode === 'inline'
                              ? isEditing
                                ? 'bg-blue-600/20'
                                : 'cursor-text hover:bg-blue-500/12'
                              : ''
                          }`}
                        >
                          {isEditing ? (
                            <input
                              type="text"
                              value={editingCell.value}
                              onChange={(e) =>
                                setEditingCell({ ...editingCell, value: e.target.value })
                              }
                              onBlur={commitCellEdit}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitCellEdit();
                                if (e.key === 'Escape') setEditingCell(null);
                              }}
                              autoFocus
                              className={`w-full min-w-[90px] px-1.5 py-0.5 rounded bg-[#060B18] border border-blue-400 text-xs text-white focus:outline-none ${
                                isNum ? 'font-mono-num text-right' : ''
                              }`}
                            />
                          ) : (
                            <div
                              className={`px-1.5 py-0.5 truncate ${
                                isNum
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
                    <td className="px-3 py-1.5 text-right">
                      <div className="inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setModalRowIndex(index);
                          }}
                          aria-label={`Edit row ${index + 1} in modal`}
                          title="Edit row in modal"
                          className="p-1 rounded text-white/75 hover:text-white hover:bg-blue-500/15 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteRow(index);
                            notifySynced('Deleted record and recalculated dashboard');
                          }}
                          aria-label={`Delete row ${index + 1}`}
                          className="p-1 rounded text-white/60 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-4 py-3 border-t border-blue-400/14 bg-[#080F20]/80 flex flex-wrap items-center justify-between gap-3 text-xs text-white/75">
          <div className="font-mono-num">
            Showing {indexedRows.length === 0 ? 0 : safePage * PAGE_SIZE + 1}–
            {Math.min((safePage + 1) * PAGE_SIZE, indexedRows.length)} of{' '}
            {indexedRows.length.toLocaleString()} editable records ({totalRows.toLocaleString()} total)
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="p-1.5 rounded-lg bg-[#0C152B] border border-blue-400/20 text-white/85 hover:text-white disabled:opacity-40 cursor-pointer"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono-num text-white">
              Page {safePage + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              className="p-1.5 rounded-lg bg-[#0C152B] border border-blue-400/20 text-white/85 hover:text-white disabled:opacity-40 cursor-pointer"
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {modalRowIndex !== null && sampleRows[modalRowIndex] && (
        <RowRecordModal
          datasetName={datasetName}
          rowIndex={modalRowIndex}
          row={sampleRows[modalRowIndex]}
          totalEditableRows={sampleRows.length}
          columns={columns}
          onSaveRow={(rIdx, updatedValues) => {
            if (onSaveRow) {
              onSaveRow(rIdx, updatedValues);
            } else {
              Object.entries(updatedValues).forEach(([col, val]) => {
                onUpdateCell(rIdx, col, val);
              });
            }
            notifySynced(`Saved Record #${rIdx + 1} and re-analyzed dashboard`);
          }}
          onDeleteRow={(rIdx) => {
            onDeleteRow(rIdx);
            notifySynced('Deleted record and recalculated dashboard');
          }}
          onNavigateRow={(nextIdx) => setModalRowIndex(nextIdx)}
          onClose={() => setModalRowIndex(null)}
        />
      )}
    </div>
  );
}
