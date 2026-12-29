import { History, RotateCcw, X } from 'lucide-react';
import { ReactNode, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDashboardStore } from '../../store/store';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { getAppThemeFilter, useAppTheme } from '../theme/AppThemeContext';

interface AppShellProps {
  title: string;
  breadcrumb?: string;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  searchPlaceholder?: string;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  hideHeader?: boolean;
  themeContent?: boolean;
  children: ReactNode;
}

export function AppShell({
  title,
  breadcrumb,
  searchQuery,
  onSearchChange,
  searchPlaceholder,
  primaryActionLabel,
  onPrimaryAction,
  hideHeader = false,
  themeContent = false,
  children,
}: AppShellProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = window.localStorage.getItem('dv_sidebar_open');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const toggleDesktopSidebar = () => {
    setDesktopSidebarOpen((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('dv_sidebar_open', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const navigate = useNavigate();
  const { theme } = useAppTheme();
  const {
    dashboards,
    recoverableSession,
    recoverLastSession,
    dismissSessionRecovery,
  } = useDashboardStore();

  const canRecover =
    Boolean(recoverableSession) &&
    dashboards.some((b) => b.id === recoverableSession?.dashboardId);

  const handleRecover = () => {
    const recoveredId = recoverLastSession();
    if (recoveredId) {
      navigate(`/dashboard/${recoveredId}`);
    }
  };

  return (
    <div className="relative flex h-screen w-full overflow-hidden bg-[#060B18] text-white">
      {/* Subtle atmospheric dark-blue gradient orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden z-0"
      >
        <div className="dv-orb-1 absolute -top-32 -left-24 h-[460px] w-[460px] rounded-full bg-blue-600/12 blur-[120px]" />
        <div className="dv-orb-2 absolute bottom-[-140px] right-[-100px] h-[520px] w-[520px] rounded-full bg-sky-500/10 blur-[130px]" />
      </div>

      <div className="relative z-10 flex h-full w-full overflow-hidden">
        <Sidebar
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
          desktopOpen={desktopSidebarOpen}
          onCloseDesktop={() => {
            setDesktopSidebarOpen(false);
            try {
              window.localStorage.setItem('dv_sidebar_open', 'false');
            } catch {
              // Ignore storage errors
            }
          }}
        />

        <div className="flex flex-1 flex-col min-w-0 h-full overflow-hidden">
          {!hideHeader && (
            <Header
              title={title}
              breadcrumb={breadcrumb}
              onOpenMobileNav={() => setMobileNavOpen(true)}
              desktopSidebarOpen={desktopSidebarOpen}
              onToggleDesktopSidebar={toggleDesktopSidebar}
              searchQuery={searchQuery}
              onSearchChange={onSearchChange}
              searchPlaceholder={searchPlaceholder}
              primaryActionLabel={primaryActionLabel}
              onPrimaryAction={onPrimaryAction}
            />
          )}

          <main
            className="flex-1 overflow-y-auto overflow-x-hidden"
            style={themeContent ? { filter: getAppThemeFilter(theme) } : undefined}
          >
            {canRecover && recoverableSession && (
              <div className="max-w-[1600px] mx-auto px-4 sm:px-6 pt-4">
                <div
                  role="status"
                  className="rounded-xl bg-[#0C1834]/95 border border-blue-400/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-lg"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/20 border border-blue-400/30 text-white shrink-0">
                      <History className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-medium text-white truncate">
                        Session changes found for{' '}
                        <span className="font-semibold text-emerald-300">
                          {recoverableSession.dashboardTitle}
                        </span>
                      </p>
                      <p className="text-[11px] text-white/75 font-mono-num">
                        {recoverableSession.changeCount}{' '}
                        {recoverableSession.changeCount === 1 ? 'change' : 'changes'} saved to session storage at{' '}
                        {new Date(recoverableSession.savedAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleRecover}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Recover Last Session</span>
                    </button>
                    <button
                      type="button"
                      onClick={dismissSessionRecovery}
                      aria-label="Dismiss session recovery prompt"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-white/75 hover:text-white hover:bg-blue-500/15 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Dismiss</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
