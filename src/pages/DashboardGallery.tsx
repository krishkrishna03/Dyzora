import { ArrowRight, Check, FolderKanban, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell';
import { useDashboardStore } from '../store/store';
import { formatDateShort } from '../utils/formatters';

export function DashboardGallery() {
  const navigate = useNavigate();
  const { dashboards, renameDashboard, deleteDashboard, setActiveDashboard } =
    useDashboardStore();

  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return dashboards;
    return dashboards.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.datasetName.toLowerCase().includes(q)
    );
  }, [dashboards, search]);

  const commitRename = (id: string) => {
    if (draftTitle.trim()) {
      renameDashboard(id, draftTitle.trim());
    }
    setEditingId(null);
  };

  return (
    <AppShell
      title="Dashboard Gallery"
      breadcrumb="Library"
      searchQuery={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search dashboards..."
      primaryActionLabel="New Dashboard"
      onPrimaryAction={() => navigate('/upload')}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        {dashboards.length === 0 ? (
          <div className="dv-glass rounded-2xl p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-blue-600/20 border border-blue-400/30 text-white flex items-center justify-center mx-auto">
              <FolderKanban className="w-6 h-6" />
            </div>
            <h2 className="font-display text-xl font-semibold text-white">
              No Saved Dashboards Yet
            </h2>
            <p className="text-sm text-white/75 max-w-md mx-auto">
              Upload a CSV, Excel, or JSON file to automatically profile your data and generate your first interactive dashboard.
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
            No dashboards match "{search}".
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((board) => (
              <div
                key={board.id}
                className="dv-glass-interactive rounded-xl p-5 flex flex-col justify-between gap-5"
              >
                <div className="space-y-2.5">
                  <div className="text-xs text-white/75 font-mono-num">
                    <span>{board.widgets.length} widgets</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>{formatDateShort(board.createdAt)}</span>
                  </div>

                  {editingId === board.id ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename(board.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        autoFocus
                        className="w-full px-2.5 py-1 rounded bg-[#091124] border border-blue-400/50 text-sm font-semibold text-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => commitRename(board.id)}
                        className="p-1.5 rounded bg-blue-600 text-white"
                        aria-label="Save title"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <h3 className="font-display text-base font-semibold text-white truncate">
                      {board.title}
                    </h3>
                  )}

                  <p className="text-xs text-white/75 truncate">
                    Source: {board.datasetName}
                  </p>
                </div>

                <div className="pt-3 border-t border-blue-400/12 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(board.id);
                        setDraftTitle(board.title);
                      }}
                      aria-label={`Rename ${board.title}`}
                      className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-blue-500/15 transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteDashboard(board.id)}
                      aria-label={`Delete ${board.title}`}
                      className="p-1.5 rounded-lg text-white/75 hover:text-rose-300 hover:bg-rose-500/15 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveDashboard(board.id);
                      navigate(`/dashboard/${board.id}`);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/35 border border-blue-400/30 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <span>Open</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
