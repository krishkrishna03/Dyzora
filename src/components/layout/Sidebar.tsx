import {
  Check,
  Database,
  FileSpreadsheet,
  FolderKanban,
  Home,
  LayoutTemplate,
  PanelLeftClose,
  Pencil,
  Plus,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { APP_NAME, APP_VERSION_NAME } from '../../config/brand';
import { useDashboardStore } from '../../store/store';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
  desktopOpen: boolean;
  onCloseDesktop: () => void;
}

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/upload', label: 'Upload Data', icon: Plus, end: false },
  { to: '/dashboards', label: 'Dashboards', icon: FolderKanban, end: false },
  { to: '/financial-intelligence', label: 'Financial Intelligence', icon: TrendingUp, end: false },
  { to: '/datasets', label: 'Datasets', icon: Database, end: false },
  { to: '/templates', label: 'Templates', icon: LayoutTemplate, end: false },
];

export function Sidebar({
  mobileOpen,
  onCloseMobile,
  desktopOpen,
  onCloseDesktop,
}: SidebarProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { dashboards, renameDashboard, deleteDashboard, setActiveDashboard } =
    useDashboardStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  const startEdit = (id: string, current: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(id);
    setDraftTitle(current);
  };

  const commitEdit = (id: string) => {
    if (draftTitle.trim()) {
      renameDashboard(id, draftTitle.trim());
    }
    setEditingId(null);
  };

  const handleDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    deleteDashboard(id);
    if (location.pathname === `/dashboard/${id}`) {
      navigate('/dashboards');
    }
  };

  const sidebarContent = (
    <aside className="flex h-full w-64 flex-col bg-[#080F20]/95 backdrop-blur-xl border-r border-blue-400/15 select-none">
      {/* Brand header */}
      <div className="flex items-center justify-between px-5 h-16 border-b border-blue-400/12 shrink-0">
        <button
          type="button"
          onClick={() => {
            navigate('/');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 rounded-md"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600/20 border border-blue-400/30 text-white">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect x="3" y="11" width="4" height="10" rx="1" fill="currentColor" opacity="0.65" />
              <rect x="10" y="6" width="4" height="15" rx="1" fill="currentColor" opacity="0.85" />
              <rect x="17" y="3" width="4" height="18" rx="1" fill="currentColor" />
            </svg>
          </span>
          <div className="min-w-0">
            <span className="block font-display text-lg font-bold tracking-tight text-white leading-tight whitespace-nowrap">
              {APP_NAME}
            </span>
            <span className="block font-mono-num text-[11px] text-white/60 leading-tight whitespace-nowrap">
              {APP_VERSION_NAME}
            </span>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onCloseDesktop}
            aria-label="Close sidebar"
            title="Close sidebar"
            className="hidden lg:inline-flex p-1.5 rounded-md text-white/75 hover:text-white hover:bg-blue-500/15 transition-colors cursor-pointer"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 rounded-md text-white/75 hover:text-white hover:bg-blue-500/15 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Primary Navigation */}
      <nav aria-label="Primary" className="px-3 py-4 space-y-1 shrink-0">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onCloseMobile}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-600/20 text-white border border-blue-400/25'
                    : 'text-white/75 hover:text-white hover:bg-blue-500/10 border border-transparent'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Divider */}
      <div className="mx-4 border-t border-blue-400/12" />

      {/* Recent Dashboards */}
      <div className="flex-1 overflow-y-auto px-3 py-4">
        <div className="flex items-center justify-between px-2 mb-2.5">
          <span className="text-xs font-medium text-white/75">
            Recent Dashboards
          </span>
          <span className="font-mono-num text-xs text-white/60">
            {dashboards.length}
          </span>
        </div>

        {dashboards.length === 0 ? (
          <div className="px-2 py-6 text-xs text-white/65 leading-relaxed">
            No saved dashboards yet. Upload a CSV, Excel, or JSON file to create your first workspace.
          </div>
        ) : (
          <ul className="space-y-1">
            {dashboards.slice(0, 12).map((board) => {
              const isActive = location.pathname === `/dashboard/${board.id}`;
              const isEditing = editingId === board.id;

              return (
                <li key={board.id} className="group relative">
                  {isEditing ? (
                    <div className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#0F1B35] border border-blue-400/35">
                      <input
                        type="text"
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitEdit(board.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        autoFocus
                        aria-label="Rename dashboard"
                        className="w-full bg-transparent text-xs text-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => commitEdit(board.id)}
                        aria-label="Save name"
                        className="p-1 text-emerald-400 hover:text-emerald-300"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div
                      onClick={() => {
                        setActiveDashboard(board.id);
                        navigate(`/dashboard/${board.id}`);
                        onCloseMobile();
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setActiveDashboard(board.id);
                          navigate(`/dashboard/${board.id}`);
                          onCloseMobile();
                        }
                      }}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-blue-600/20 text-white border border-blue-400/25'
                          : 'text-white/75 hover:text-white hover:bg-blue-500/10 border border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileSpreadsheet className="w-3.5 h-3.5 shrink-0 text-white/65" />
                        <span className="truncate font-medium">{board.title}</span>
                      </div>

                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                        <button
                          type="button"
                          onClick={(e) => startEdit(board.id, board.title, e)}
                          aria-label={`Rename ${board.title}`}
                          className="p-1 rounded hover:bg-blue-500/20 text-white/75 hover:text-white"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDelete(board.id, e)}
                          aria-label={`Delete ${board.title}`}
                          className="p-1 rounded hover:bg-rose-500/20 text-white/75 hover:text-rose-300"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Footer note */}
      <div className="px-4 py-3 border-t border-blue-400/12 text-[11px] text-white/60 shrink-0 space-y-0.5">
        <div className="font-mono-num text-white/75">
          {APP_NAME} · {APP_VERSION_NAME}
        </div>
        <div>Stored locally in browser IndexedDB</div>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <div
        className={`hidden lg:block h-full shrink-0 overflow-hidden transition-all duration-200 ease-out ${
          desktopOpen ? 'w-64 opacity-100' : 'w-0 opacity-0 pointer-events-none'
        }`}
        aria-hidden={!desktopOpen}
      >
        {sidebarContent}
      </div>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
