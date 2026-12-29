import { Calendar, Check, ChevronDown, Filter, RotateCcw, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnalysisResult, DashboardFilters, DataRow } from '../../types/analytics';
import { isNullishValue } from '../../utils/dataParser';

interface SlicerPanelProps {
  analysis: AnalysisResult;
  sampleRows: DataRow[];
  filters: DashboardFilters;
  onChange: (next: DashboardFilters) => void;
}

interface SlicerOption {
  label: string;
  count: number;
}

interface DropdownFilterProps {
  column: string;
  options: SlicerOption[];
  selected: string[];
  onToggle: (val: string) => void;
  onSelectAll: (vals: string[]) => void;
  onClearCol: () => void;
}

function CategoricalDropdown({
  column,
  options,
  selected,
  onToggle,
  onSelectAll,
  onClearCol,
}: DropdownFilterProps) {
  const [open, setOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const [search, setSearch] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleToggleOpen = () => {
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      setAlignRight(rect.left + 264 > window.innerWidth - 16);
    }
    setOpen((o) => !o);
  };

  const filteredOpts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, search]);

  const colLabel = column.replace(/_/g, ' ');
  const buttonSummary =
    selected.length === 1
      ? `${colLabel}: ${selected[0]}`
      : selected.length > 1
        ? `${colLabel} (${selected.length})`
        : colLabel;

  return (
    <div ref={ref} className={`relative ${open ? 'z-50' : 'z-10'}`}>
      <button
        ref={btnRef}
        type="button"
        onClick={handleToggleOpen}
        aria-expanded={open}
        className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap max-w-[220px] cursor-pointer ${
          selected.length > 0
            ? 'bg-blue-600/28 border-blue-400/55 text-white'
            : 'bg-[#0C152B] border-blue-400/25 text-white/90 hover:border-blue-400/50 hover:text-white'
        }`}
      >
        <span className="truncate">{buttonSummary}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 opacity-80 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          className={`absolute top-full mt-1.5 z-50 w-64 max-w-[calc(100vw-2rem)] rounded-xl bg-[#0A1328] border border-blue-400/35 shadow-2xl p-2.5 ${
            alignRight ? 'right-0' : 'left-0'
          }`}
        >
          <div className="flex items-center justify-between gap-2 pb-2 mb-1.5 border-b border-blue-400/15">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${colLabel}...`}
              autoFocus
              className="w-full px-2.5 py-1.5 text-xs rounded-md bg-[#060B18] border border-blue-400/22 text-white placeholder:text-white/45 focus:outline-none focus:border-blue-400/60"
            />
          </div>

          <div className="flex items-center justify-between px-1 pb-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => onSelectAll(filteredOpts.map((o) => o.label))}
              className="text-white/80 hover:text-white cursor-pointer"
            >
              Select all ({filteredOpts.length})
            </button>
            {selected.length > 0 && (
              <button
                type="button"
                onClick={onClearCol}
                className="text-amber-300 hover:text-amber-200 font-medium cursor-pointer"
              >
                Clear ({selected.length})
              </button>
            )}
          </div>

          <div className="max-h-60 overflow-y-auto space-y-0.5 pr-0.5">
            {filteredOpts.length === 0 ? (
              <div className="py-4 text-center text-xs text-white/60">No matching values</div>
            ) : (
              filteredOpts.map((opt) => {
                const checked = selected.includes(opt.label);
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => onToggle(opt.label)}
                    className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-xs text-left transition-colors cursor-pointer ${
                      checked
                        ? 'bg-blue-600/25 text-white'
                        : 'text-white/85 hover:bg-blue-500/15 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                          checked
                            ? 'bg-blue-600 border-blue-400 text-white'
                            : 'border-blue-400/45 bg-transparent'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                      <span className="truncate">{opt.label}</span>
                    </span>
                    {opt.count > 0 && (
                      <span className="font-mono-num text-[11px] text-white/55 shrink-0">
                        {opt.count.toLocaleString()}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const GRANULARITIES: { id: 'auto' | 'day' | 'month' | 'year'; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'day', label: 'Day' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
];

export function SlicerPanel({ analysis, sampleRows, filters, onChange }: SlicerPanelProps) {
  const filterableColumns = useMemo(() => {
    const distMap = new Map(analysis.distributions.map((d) => [d.column, d]));

    let candidateCols = analysis.distributions
      .filter((d) => d.uniqueCount >= 2 && d.uniqueCount <= 100)
      .slice(0, 6)
      .map((d) => d.column);

    if (candidateCols.length === 0) {
      candidateCols = analysis.columns
        .filter((c) => (c.role === 'dimension' || c.role === 'flag') && c.uniqueCount >= 2)
        .slice(0, 6)
        .map((c) => c.name);
    }

    return candidateCols
      .map((col) => {
        const counts = new Map<string, number>();
        for (let i = 0; i < sampleRows.length; i++) {
          const v = sampleRows[i]?.[col];
          if (!isNullishValue(v)) {
            const key = String(v).trim();
            if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
          }
        }

        let options: SlicerOption[];
        if (counts.size > 0) {
          options = Array.from(counts.entries())
            .map(([label, count]) => ({ label, count }))
            .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
            .slice(0, 100);
        } else {
          const dist = distMap.get(col);
          options = (dist?.topValues ?? []).map((t) => ({
            label: t.label,
            count: t.count,
          }));
        }

        return {
          column: col,
          options,
        };
      })
      .filter((fc) => fc.options.length >= 2);
  }, [analysis.distributions, analysis.columns, sampleRows]);

  const dateCol = analysis.dateColumns[0];

  const activePairs = useMemo(() => {
    const pairs: { col: string; val: string }[] = [];
    for (const [col, vals] of Object.entries(filters.categorical || {})) {
      for (const val of vals || []) {
        pairs.push({ col, val });
      }
    }
    return pairs;
  }, [filters.categorical]);

  const activeFilterCount =
    activePairs.length + (filters.dateStart ? 1 : 0) + (filters.dateEnd ? 1 : 0);

  const toggleOption = (col: string, val: string) => {
    const cur = filters.categorical?.[col] ?? [];
    const next = cur.includes(val) ? cur.filter((v) => v !== val) : [...cur, val];
    onChange({
      ...filters,
      categorical: {
        ...filters.categorical,
        [col]: next,
      },
    });
  };

  const selectAllForColumn = (col: string, vals: string[]) => {
    const existing = filters.categorical?.[col] ?? [];
    const merged = Array.from(new Set([...existing, ...vals]));
    onChange({
      ...filters,
      categorical: {
        ...filters.categorical,
        [col]: merged,
      },
    });
  };

  const clearColumn = (col: string) => {
    onChange({
      ...filters,
      categorical: {
        ...filters.categorical,
        [col]: [],
      },
    });
  };

  const clearDateRange = () => {
    onChange({
      ...filters,
      dateColumn: dateCol,
      dateStart: '',
      dateEnd: '',
    });
  };

  const clearAll = () => {
    onChange({
      categorical: {},
      dateColumn: dateCol,
      dateStart: '',
      dateEnd: '',
      timeGranularity: 'auto',
    });
  };

  const hasAnySlicer = filterableColumns.length > 0 || Boolean(dateCol) || activePairs.length > 0;

  return (
    <div className="relative z-30 dv-glass rounded-xl px-4 py-3 space-y-2.5">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-white mr-1 shrink-0">
          <Filter className="w-3.5 h-3.5 text-white/85" />
          <span>Slicers</span>
          {activeFilterCount > 0 && (
            <span className="font-mono-num text-[11px] text-emerald-300">
              ({activeFilterCount})
            </span>
          )}
        </div>

        {!hasAnySlicer ? (
          <span className="text-xs text-white/65">
            No multi-value categorical or date columns available for slicing in this dataset.
          </span>
        ) : (
          <>
            {filterableColumns.map((fc) => (
              <CategoricalDropdown
                key={fc.column}
                column={fc.column}
                options={fc.options}
                selected={filters.categorical?.[fc.column] ?? []}
                onToggle={(val) => toggleOption(fc.column, val)}
                onSelectAll={(vals) => selectAllForColumn(fc.column, vals)}
                onClearCol={() => clearColumn(fc.column)}
              />
            ))}

            {dateCol && (
              <>
                <div className="flex flex-wrap items-center gap-2 bg-[#0C152B] border border-blue-400/25 rounded-lg px-2.5 py-1 text-xs">
                  <Calendar className="w-3.5 h-3.5 text-white/80 shrink-0" />
                  <span className="text-white/85 whitespace-nowrap">
                    {dateCol.replace(/_/g, ' ')}:
                  </span>
                  <input
                    type="date"
                    value={filters.dateStart ?? ''}
                    min={analysis.timeSeries?.minDate}
                    max={analysis.timeSeries?.maxDate}
                    onChange={(e) =>
                      onChange({ ...filters, dateColumn: dateCol, dateStart: e.target.value })
                    }
                    aria-label="Start date"
                    style={{ colorScheme: 'dark' }}
                    className="bg-transparent text-white focus:outline-none text-xs font-mono-num min-w-[120px]"
                  />
                  <span className="text-white/55">–</span>
                  <input
                    type="date"
                    value={filters.dateEnd ?? ''}
                    min={analysis.timeSeries?.minDate}
                    max={analysis.timeSeries?.maxDate}
                    onChange={(e) =>
                      onChange({ ...filters, dateColumn: dateCol, dateEnd: e.target.value })
                    }
                    aria-label="End date"
                    style={{ colorScheme: 'dark' }}
                    className="bg-transparent text-white focus:outline-none text-xs font-mono-num min-w-[120px]"
                  />
                  {(filters.dateStart || filters.dateEnd) && (
                    <button
                      type="button"
                      onClick={clearDateRange}
                      aria-label="Clear date range"
                      className="p-0.5 rounded text-white/70 hover:text-white cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Segmented Time Granularity Switcher */}
                <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#080F20] border border-blue-400/22">
                  {GRANULARITIES.map((g) => {
                    const active = (filters.timeGranularity ?? 'auto') === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => onChange({ ...filters, timeGranularity: g.id })}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-blue-600/35 text-white'
                            : 'text-white/75 hover:text-white'
                        }`}
                      >
                        {g.label}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={clearAll}
                className="ml-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-white/90 hover:text-white hover:bg-blue-500/20 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset ({activeFilterCount})</span>
              </button>
            )}
          </>
        )}
      </div>

      {/* Active cross-filter / slicer remove buttons */}
      {activePairs.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-blue-400/12 text-xs">
          <span className="text-[11px] text-white/70">Active filters:</span>
          {activePairs.map(({ col, val }) => (
            <button
              key={`${col}::${val}`}
              type="button"
              onClick={() => toggleOption(col, val)}
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-blue-600/25 border border-blue-400/35 text-white hover:bg-blue-600/40 transition-colors cursor-pointer"
            >
              <span className="text-white/75">{col.replace(/_/g, ' ')}:</span>
              <span className="font-medium">{val}</span>
              <X className="w-3 h-3 opacity-85" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
