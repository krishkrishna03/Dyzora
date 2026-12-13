import { Menu, PanelLeftClose, PanelLeftOpen, Plus, Search } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ThemePicker } from './ThemePicker';

interface HeaderProps {
  title: string;
  breadcrumb?: string;
  onOpenMobileNav: () => void;
  desktopSidebarOpen?: boolean;
  onToggleDesktopSidebar?: () => void;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  searchPlaceholder?: string;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
}

export function Header({
  title,
  breadcrumb,
  onOpenMobileNav,
  desktopSidebarOpen = true,
  onToggleDesktopSidebar,
  searchQuery,
  onSearchChange,
  searchPlaceholder = 'Search...',
  primaryActionLabel,
  onPrimaryAction,
}: HeaderProps) {
  const navigate = useNavigate();

  return (
    <header className="sticky top-0 z-45 h-16 px-4 sm:px-6 flex items-center justify-between gap-4 bg-[#060B18]/80 backdrop-blur-xl border-b border-blue-400/14 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 rounded-lg text-white/85 hover:text-white hover:bg-blue-500/10 transition-colors shrink-0 cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>

        {onToggleDesktopSidebar && (
          <button
            type="button"
            onClick={onToggleDesktopSidebar}
            aria-label={desktopSidebarOpen ? 'Close sidebar' : 'Open sidebar'}
            title={desktopSidebarOpen ? 'Close sidebar' : 'Open sidebar'}
            className="hidden lg:inline-flex items-center justify-center p-2 rounded-lg text-white/85 hover:text-white hover:bg-blue-500/15 border border-blue-400/20 hover:border-blue-400/40 transition-colors shrink-0 cursor-pointer"
          >
            {desktopSidebarOpen ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeftOpen className="w-4 h-4" />
            )}
          </button>
        )}

        <div className="min-w-0 flex items-center gap-2">
          {breadcrumb && (
            <>
              <span className="hidden sm:inline text-sm text-white/75 whitespace-nowrap">
                {breadcrumb}
              </span>
              <span className="hidden sm:inline text-white/50" aria-hidden="true">
                /
              </span>
            </>
          )}
          <h1 className="font-display text-base sm:text-lg font-semibold text-white truncate">
            {title}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {onSearchChange !== undefined && (
          <div className="relative hidden sm:block w-56 md:w-64">
            <Search className="w-4 h-4 text-white/65 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery ?? ''}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg bg-[#0D162E] border border-blue-400/20 text-white placeholder:text-white/45 focus:outline-none focus:border-blue-400/60 transition-colors"
            />
          </div>
        )}

        {primaryActionLabel && onPrimaryAction ? (
          <button
            type="button"
            onClick={onPrimaryAction}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{primaryActionLabel}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => navigate('/upload')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Dashboard</span>
          </button>
        )}
        <ThemePicker />
      </div>
    </header>
  );
}
