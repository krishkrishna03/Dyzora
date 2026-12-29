import { ChevronLeft, ChevronRight, RefreshCw, RotateCcw, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ColumnProfile, DataRow } from '../../types/analytics';

interface RowRecordModalProps {
  datasetName?: string;
  rowIndex: number;
  row: DataRow;
  totalEditableRows?: number;
  columns: ColumnProfile[];
  onSaveRow: (rowIndex: number, updatedValues: Record<string, string>) => void;
  onDeleteRow?: (rowIndex: number) => void;
  onNavigateRow?: (nextRowIndex: number) => void;
  onClose: () => void;
}

function toStringValue(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val);
}

export function RowRecordModal({
  datasetName,
  rowIndex,
  row,
  totalEditableRows,
  columns,
  onSaveRow,
  onDeleteRow,
  onNavigateRow,
  onClose,
}: RowRecordModalProps) {
  const initialValues = useMemo(() => {
    const map: Record<string, string> = {};
    for (const col of columns) {
      map[col.name] = toStringValue(row?.[col.name]);
    }
    return map;
  }, [columns, row]);

  const [draftValues, setDraftValues] = useState<Record<string, string>>(initialValues);

  useEffect(() => {
    setDraftValues(initialValues);
  }, [initialValues, rowIndex]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const modifiedColumns = useMemo(
    () =>
      columns
        .map((c) => c.name)
        .filter((name) => (draftValues[name] ?? '') !== (initialValues[name] ?? '')),
    [columns, draftValues, initialValues]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveRow(rowIndex, draftValues);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="row-record-modal-title"
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl bg-[#091124] border border-blue-400/25 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-blue-400/15 flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h3
              id="row-record-modal-title"
              className="font-display text-lg font-semibold text-white truncate"
            >
              Edit Record #{rowIndex + 1}
            </h3>
            <p className="text-xs text-white/75 mt-0.5 truncate">
              {datasetName ? <span>{datasetName}</span> : <span>Dataset Row</span>}
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="font-mono-num">{columns.length} fields</span>
              {modifiedColumns.length > 0 && (
                <>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span className="text-amber-300 font-medium">
                    {modifiedColumns.length} {modifiedColumns.length === 1 ? 'change' : 'changes'} staged
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onNavigateRow && totalEditableRows !== undefined && (
              <div className="flex items-center gap-1 mr-1">
                <button
                  type="button"
                  disabled={rowIndex <= 0}
                  onClick={() => onNavigateRow(rowIndex - 1)}
                  aria-label="Previous record"
                  className="p-1.5 rounded-lg bg-[#0D1730] border border-blue-400/20 text-white/85 hover:text-white disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={rowIndex >= totalEditableRows - 1}
                  onClick={() => onNavigateRow(rowIndex + 1)}
                  aria-label="Next record"
                  className="p-1.5 rounded-lg bg-[#0D1730] border border-blue-400/20 text-white/85 hover:text-white disabled:opacity-35 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close record editor"
              className="p-2 rounded-lg text-white/75 hover:text-white hover:bg-blue-500/15 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Editable Cell Fields */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {columns.map((col) => {
              const value = draftValues[col.name] ?? '';
              const original = initialValues[col.name] ?? '';
              const isModified = value !== original;
              const isMeasure = col.role === 'measure';
              const isIsoDate =
                col.role === 'date' && (value === '' || /^\d{4}-\d{2}-\d{2}$/.test(value));

              return (
                <div
                  key={col.name}
                  className={`rounded-xl p-3 border transition-colors ${
                    isModified
                      ? 'bg-blue-950/35 border-blue-400/50'
                      : 'bg-[#070E20] border-blue-400/15'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor={`field-${col.name}`}
                      className="text-xs font-medium text-white truncate"
                    >
                      {col.name}
                    </label>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] text-white/55 capitalize">
                        {col.type} · {col.role}
                      </span>
                      {isModified && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftValues((prev) => ({ ...prev, [col.name]: original }))
                          }
                          title={`Revert to "${original || 'empty'}"`}
                          aria-label={`Revert ${col.name}`}
                          className="p-0.5 text-white/75 hover:text-white cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  <input
                    id={`field-${col.name}`}
                    type={isIsoDate ? 'date' : 'text'}
                    inputMode={isMeasure ? 'decimal' : undefined}
                    value={value}
                    onChange={(e) =>
                      setDraftValues((prev) => ({ ...prev, [col.name]: e.target.value }))
                    }
                    placeholder={isMeasure ? '0' : 'Empty'}
                    className={`w-full px-3 py-2 rounded-lg bg-[#050A16] border text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-blue-400 [color-scheme:dark] ${
                      isModified ? 'border-blue-400/50' : 'border-blue-400/20'
                    } ${isMeasure ? 'font-mono-num' : ''}`}
                  />

                  {isModified && (
                    <div className="mt-1 text-[11px] text-amber-200/90 truncate font-mono-num">
                      Previous: {original === '' ? 'Empty' : original}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-blue-400/15 bg-[#070D1D] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div>
            {onDeleteRow && (
              <button
                type="button"
                onClick={() => {
                  onDeleteRow(rowIndex);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-rose-300 hover:bg-rose-500/15 border border-rose-500/25 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Record</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-white/80 hover:text-white hover:bg-blue-500/10 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Save &amp; Re-Analyze Dataset</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
