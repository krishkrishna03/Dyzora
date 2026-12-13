import { ArrowRight, Database, LayoutTemplate, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell';
import { useDashboardStore, useDatasetStore, useTemplateStore } from '../store/store';
import { DatasetRecord, TemplateRecord } from '../types/analytics';
import { formatDateShort } from '../utils/formatters';

export function TemplateGallery() {
  const navigate = useNavigate();
  const { templates, incrementUsage, deleteTemplate } = useTemplateStore();
  const { datasets } = useDatasetStore();
  const { createDashboardFromTemplate } = useDashboardStore();

  const [search, setSearch] = useState('');
  const [applyingTemplate, setApplyingTemplate] = useState<TemplateRecord | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
    );
  }, [templates, search]);

  const handleApplyToDataset = (template: TemplateRecord, dataset: DatasetRecord) => {
    incrementUsage(template.id);
    const board = createDashboardFromTemplate({ template, dataset });
    setApplyingTemplate(null);
    navigate(`/dashboard/${board.id}`);
  };

  return (
    <AppShell
      title="Template Gallery"
      breadcrumb="Library"
      searchQuery={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search templates..."
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        {filtered.length === 0 ? (
          <div className="dv-glass rounded-xl p-8 text-center text-sm text-white/75">
            No templates match "{search}".
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((tpl) => (
              <div
                key={tpl.id}
                className="dv-glass-interactive rounded-xl p-5 flex flex-col justify-between gap-5"
              >
                <div className="space-y-2.5">
                  <div className="text-xs text-white/75">
                    <span>{tpl.category}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="font-mono-num">{tpl.widgetBlueprints.length} widgets</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="font-mono-num">{tpl.usageCount} uses</span>
                  </div>

                  <h3 className="font-display text-base font-semibold text-white">
                    {tpl.name}
                  </h3>

                  <p className="text-xs text-white/75 leading-relaxed">
                    {tpl.description}
                  </p>

                  <div className="text-[11px] text-white/60 pt-1">
                    {tpl.widgetBlueprints.map((b) => b.type.replace('_', ' ')).join(' · ')}
                  </div>
                </div>

                <div className="pt-3 border-t border-blue-400/12 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[11px] text-white/60">
                    {!tpl.isBuiltIn ? (
                      <button
                        type="button"
                        onClick={() => deleteTemplate(tpl.id)}
                        aria-label={`Delete ${tpl.name}`}
                        className="p-1.5 rounded-lg text-white/75 hover:text-rose-300 hover:bg-rose-500/15 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <span>Built-in · {formatDateShort(tpl.createdAt)}</span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setApplyingTemplate(tpl)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/35 border border-blue-400/30 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <LayoutTemplate className="w-3.5 h-3.5" />
                    <span>Apply to Dataset</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Dataset Picker Modal */}
      {applyingTemplate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-[#091124] border border-blue-400/25 p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-semibold text-white">
                  Apply "{applyingTemplate.name}"
                </h3>
                <p className="text-xs text-white/75 mt-0.5">
                  Choose an uploaded dataset to map into this template's layout.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApplyingTemplate(null)}
                className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-blue-500/15 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {datasets.length === 0 ? (
              <div className="rounded-xl bg-[#0D1730] border border-blue-400/15 p-6 text-center space-y-3">
                <p className="text-sm text-white/85">No datasets available yet.</p>
                <button
                  type="button"
                  onClick={() => navigate('/upload')}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
                >
                  Upload Dataset First
                </button>
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto space-y-2">
                {datasets.map((ds) => (
                  <button
                    key={ds.id}
                    type="button"
                    onClick={() => handleApplyToDataset(applyingTemplate, ds)}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#0D1730] hover:bg-[#132145] border border-blue-400/15 hover:border-blue-400/40 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Database className="w-4 h-4 text-white/80 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-white truncate">
                          {ds.name}
                        </div>
                        <div className="text-xs text-white/75 font-mono-num">
                          {ds.totalRows.toLocaleString()} rows · {ds.columns.length} columns
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-white/65 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
