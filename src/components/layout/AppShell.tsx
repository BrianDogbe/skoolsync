import { useEffect, useState, type ReactNode } from 'react';
import {
  BarChart3,
  CalendarClock,
  CheckSquare,
  ClipboardList,
  FileText,
  LayoutDashboard,
  Menu,
  Moon,
  Settings,
  Sun,
  Trophy,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import type { NavSection } from '../../types/school';
import { ToastBanner } from './ToastBanner';

interface NavItem {
  id: NavSection;
  label: string;
  group: 'Academics' | 'Operations';
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: readonly NavItem[] = [
  { id: 'overview', label: 'Overview', group: 'Academics', icon: LayoutDashboard },
  { id: 'students', label: 'Students', group: 'Academics', icon: Users },
  { id: 'scores', label: 'Scores & Grades', group: 'Academics', icon: ClipboardList },
  { id: 'attendance', label: 'Attendance', group: 'Academics', icon: CheckSquare },
  { id: 'reports', label: 'Reports & Slips', group: 'Academics', icon: FileText },
  { id: 'league', label: 'League Table', group: 'Academics', icon: Trophy },
  { id: 'finance', label: 'Finance & Fees', group: 'Operations', icon: Wallet },
  { id: 'timetable', label: 'Timetable', group: 'Operations', icon: CalendarClock },
  { id: 'settings', label: 'Settings', group: 'Operations', icon: Settings },
];

interface AppShellProps {
  children: ReactNode;
  headerAction?: ReactNode;
}

export function AppShell({ children, headerAction }: AppShellProps) {
  const { db, theme, activeNav, setActiveNav, toggleTheme } = useSchool();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const currentItem = NAV_ITEMS.find((item) => item.id === activeNav) ?? NAV_ITEMS[0];
  const isDark = theme === 'dark';

  useEffect(() => {
    if (!drawerOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [drawerOpen]);

  const handleNavigate = (id: NavSection) => {
    setActiveNav(id);
    setDrawerOpen(false);
    window.scrollTo({ top: 0 });
  };

  const renderNavList = () => (
    <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 py-4">
      {(['Academics', 'Operations'] as const).map((group) => (
        <div key={group}>
          <p className="px-3 text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {group}
          </p>
          <ul className="mt-2 space-y-1">
            {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-10 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-400 ${
                      active
                        ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200'
                        : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-50'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Desktop sidebar */}
      <aside
        aria-label="Workspace navigation"
        className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-zinc-200 bg-white lg:flex dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="flex h-16 items-center gap-2.5 border-b border-zinc-200 px-5 dark:border-zinc-800">
          <BarChart3 className="h-5 w-5 shrink-0 text-blue-700 dark:text-blue-400" aria-hidden="true" />
          <span className="font-display text-base font-bold tracking-tight text-zinc-950 truncate dark:text-zinc-50">
            SkoolSync
          </span>
        </div>

        {renderNavList()}

        <div className="border-t border-zinc-200 px-5 py-3.5 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
          <p className="truncate font-medium text-zinc-800 dark:text-zinc-200">
            {db.school.name}
          </p>
          <p className="mt-0.5 font-mono tabular-nums">
            {db.students.length} students · {db.school.year}
          </p>
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      {drawerOpen ? (
        <div
          className="no-print fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            className="fixed inset-0 bg-zinc-950/50"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex h-16 items-center justify-between border-b border-zinc-200 px-5 dark:border-zinc-800">
              <div className="flex items-center gap-2.5">
                <BarChart3 className="h-5 w-5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                <span className="font-display text-base font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                  SkoolSync
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            {renderNavList()}
          </aside>
        </div>
      ) : null}

      {/* Main viewport */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-zinc-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6 lg:px-8 dark:border-zinc-800 dark:bg-zinc-900/95">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-100 lg:hidden dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden truncate text-zinc-500 sm:inline dark:text-zinc-400">
                {db.school.name}
              </span>
              <span className="hidden text-zinc-400 sm:inline" aria-hidden="true">
                /
              </span>
              <span className="truncate font-display font-semibold text-zinc-950 dark:text-zinc-50">
                {currentItem.label}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {headerAction}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 transition-colors duration-150 hover:bg-zinc-100 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:focus-visible:outline-blue-400"
            >
              {isDark ? (
                <Sun className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{isDark ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>

      <ToastBanner />
    </div>
  );
}
