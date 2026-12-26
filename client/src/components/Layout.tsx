import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderTree,
  BookOpen,
  FilePlus2,
  CalendarRange,
  BarChart3,
  Scale,
  Settings,
  ArrowRightLeft,
  Receipt,
  ShoppingCart,
  Wallet,
  LogOut,
  Building2,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  Sun,
  Moon,
  SlidersHorizontal,
  Globe2,
  Search,
  HelpCircle,
  Bell,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { tr } from '../utils/i18n';
import { HowToUseModal } from './HowToUseModal';
import { QuickTour } from './QuickTour';
import { APP_NOTIFICATIONS } from '../data/notifications';
import { ChartCustomizerButton } from './ChartCustomizer';

export const ACCOUNTING_LINKS = [
  { to: '/accounting/overview', label: 'Accounting Overview', icon: LayoutDashboard },
  { to: '/accounting/coa', label: 'Chart of Accounts', icon: FolderTree },
  { to: '/accounting/journals', label: 'Journals', icon: BookOpen },
  { to: '/accounting/manual-journals', label: 'Manual Journals', icon: FilePlus2 },
  { to: '/accounting/periods', label: 'Periods', icon: CalendarRange },
  { to: '/accounting/reports', label: 'Financial Reports', icon: BarChart3 },
  { to: '/accounting/reconciliation', label: 'Reconciliation', icon: Scale },
  { to: '/accounting/settings', label: 'Book Settings', icon: Settings },
  { to: '/accounting/cutover', label: 'Cutover', icon: ArrowRightLeft },
];

export const ERP_LINKS = [
  { to: '/erp/sales', label: 'Sales & Receipts', icon: Receipt },
  { to: '/erp/purchases', label: 'Purchases & Bills', icon: ShoppingCart },
  { to: '/erp/expenses', label: 'Expenses & Assets', icon: Wallet },
];

const SYSTEM_LINKS = [
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/settings', label: 'Settings', icon: SlidersHorizontal },
];

export const Layout: React.FC = () => {
  const { user, erpContext, logout } = useAuth();
  const {
    prefs,
    theme,
    language,
    setTheme,
    setLanguage,
    compactSidebar: collapsed,
    setCompactSidebar: setCollapsed,
  } = useTheme();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuQuery, setMenuQuery] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [readIds, setReadIds] = useState<string[]>(
    () => JSON.parse(localStorage.getItem('erp_read_notifications') || '[]') as string[]
  );
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (collapsed) setCollapsed(false);
        setTimeout(() => searchInputRef.current?.focus(), 0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [collapsed, setCollapsed]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const isSidebarDark =
    prefs.sidebarStyle === 'dark' || (prefs.sidebarStyle === 'match' && theme === 'dark');

  const hiddenSet = new Set(prefs.hiddenNavPaths || []);
  const q = menuQuery.trim().toLowerCase();
  const matchesQuery = (label: string) =>
    !q ||
    label.toLowerCase().includes(q) ||
    tr(language, label).toLowerCase().includes(q);

  const visibleAccountingLinks = ACCOUNTING_LINKS.filter(
    (l) => !hiddenSet.has(l.to) && matchesQuery(l.label)
  );
  const visibleErpLinks = ERP_LINKS.filter(
    (l) => !hiddenSet.has(l.to) && matchesQuery(l.label)
  );
  const visibleSystemLinks = SYSTEM_LINKS.filter((l) => matchesQuery(l.label));

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        data-tour="sidebar"
        className={`fixed md:sticky top-0 left-0 z-40 h-screen flex flex-col shrink-0 border-r transition-all duration-200 ${
          isSidebarDark
            ? 'bg-[#0f172a] text-[#f1f5f9] border-[#1e293b]'
            : 'bg-[#ffffff] text-[#1e293b] border-[#e2e8f0]'
        } ${collapsed ? 'md:w-20' : 'md:w-64'} w-64 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div
          className={`h-16 flex items-center border-b shrink-0 ${
            collapsed ? 'justify-center px-2 gap-1' : 'justify-between gap-2 px-4'
          } ${
            isSidebarDark ? 'border-[#1e293b]' : 'border-[#e2e8f0]'
          }`}
        >
          <div className={`flex items-center min-w-0 ${collapsed ? 'justify-center' : 'gap-3'}`}>
            <div className="h-9 w-9 rounded-lg bg-indigo-600 flex items-center justify-center font-bold text-white shrink-0">
              {(prefs.brandMark || 'LC').slice(0, 3).toUpperCase()}
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div
                  className={`text-sm font-semibold tracking-tight truncate ${
                    isSidebarDark ? 'text-[#ffffff]' : 'text-[#0f172a]'
                  }`}
                >
                  {prefs.brandTitle || 'LedgerCore ERP'}
                </div>
                <div
                  className={`text-xs truncate ${
                    isSidebarDark ? 'text-[#94a3b8]' : 'text-[#64748b]'
                  }`}
                >
                  {prefs.brandSubtitle || 'Double-Entry Accounting'}
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? tr(language, 'Expand sidebar') : tr(language, 'Collapse sidebar')}
            aria-expanded={!collapsed}
            title={collapsed ? tr(language, 'Expand sidebar') : tr(language, 'Collapse sidebar')}
            className={`hidden md:inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${
              isSidebarDark
                ? 'text-[#94a3b8] hover:bg-[#1e293b] hover:text-[#ffffff]'
                : 'text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#0f172a]'
            }`}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            title="Close menu"
            className={`md:hidden p-1.5 rounded-lg ${
              isSidebarDark
                ? 'text-[#94a3b8] hover:bg-[#1e293b] hover:text-[#ffffff]'
                : 'text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#0f172a]'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!collapsed && (
          <div className="px-3 pt-3 pb-1 shrink-0">
            <div className="relative">
              <Search
                className={`h-3.5 w-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                  isSidebarDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              />
              <input
                ref={searchInputRef}
                data-tour="search"
                type="text"
                value={menuQuery}
                onChange={(e) => setMenuQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setMenuQuery('');
                    e.currentTarget.blur();
                  }
                }}
                placeholder={tr(language, 'Search menu')}
                className={`w-full h-9 ps-8 pe-16 rounded-lg border text-xs transition focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 ${
                  isSidebarDark
                    ? 'bg-slate-900/70 border-slate-700 text-slate-100 placeholder:text-slate-500'
                    : 'bg-white border-slate-200 text-slate-800 placeholder:text-slate-400'
                }`}
              />
              {menuQuery ? (
                <button
                  type="button"
                  onClick={() => setMenuQuery('')}
                  title="Clear search"
                  className="absolute end-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : (
                <kbd
                  className={`absolute end-2 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded border font-mono text-[10px] leading-none pointer-events-none ${
                    isSidebarDark
                      ? 'bg-slate-800 border-slate-700 text-slate-400'
                      : 'bg-slate-50 border-slate-200 text-slate-500'
                  }`}
                >
                  Ctrl K
                </kbd>
              )}
            </div>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto no-scrollbar px-3 py-3 space-y-4">
          {visibleAccountingLinks.length > 0 && (
            <div data-tour="modules">
              {!collapsed && (
                <div className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {tr(language, 'Accounting')}
                </div>
              )}
              <div className="space-y-1">
                {visibleAccountingLinks.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      data-tour={item.to === '/accounting/overview' ? 'overview' : undefined}
                      to={item.to}
                      title={collapsed ? tr(language, item.label) : undefined}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center ${
                          collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
                        } py-2 rounded-lg text-sm font-medium transition ${
                          isActive
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : isSidebarDark
                            ? 'text-[#cbd5e1] hover:bg-[#1e293b] hover:text-[#ffffff]'
                            : 'text-[#475569] hover:bg-[#f1f5f9] hover:text-[#0f172a]'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!collapsed && <span className="truncate">{tr(language, item.label)}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          )}

          {visibleErpLinks.length > 0 && (
            <div>
              {!collapsed && (
                <div className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {tr(language, 'ERP Operations')}
                </div>
              )}
              <div className="space-y-1">
                {visibleErpLinks.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      title={collapsed ? tr(language, item.label) : undefined}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center ${
                          collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
                        } py-2 rounded-lg text-sm font-medium transition ${
                          isActive
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : isSidebarDark
                            ? 'text-[#cbd5e1] hover:bg-[#1e293b] hover:text-[#ffffff]'
                            : 'text-[#475569] hover:bg-[#f1f5f9] hover:text-[#0f172a]'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!collapsed && <span className="truncate">{tr(language, item.label)}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          )}

          {visibleSystemLinks.length > 0 && (
          <div>
            {!collapsed && (
              <div className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {tr(language, 'Preferences')}
              </div>
            )}
            <div className="space-y-1">
              {visibleSystemLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    title={collapsed ? tr(language, item.label) : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center ${
                        collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
                      } py-2 rounded-lg text-sm font-medium transition ${
                        isActive
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : isSidebarDark
                          ? 'text-[#cbd5e1] hover:bg-[#1e293b] hover:text-[#ffffff]'
                          : 'text-[#475569] hover:bg-[#f1f5f9] hover:text-[#0f172a]'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!collapsed && <span className="truncate">{tr(language, item.label)}</span>}
                  </NavLink>
                );
              })}
            </div>
          </div>
          )}

          {q &&
            visibleAccountingLinks.length === 0 &&
            visibleErpLinks.length === 0 &&
            visibleSystemLinks.length === 0 && (
              <div className="px-3 py-6 text-center text-xs text-slate-400">
                {tr(language, 'No matching menu items')}
              </div>
            )}
        </nav>

        <Link
          to="/settings"
          data-tour="profile"
          onClick={() => setMobileOpen(false)}
          title="My Profile & Appearance"
          className={`block p-4 border-t text-xs shrink-0 transition ${
            isSidebarDark
              ? 'border-[#1e293b] text-[#94a3b8] hover:bg-[#1e293b]'
              : 'border-[#e2e8f0] text-[#64748b] hover:bg-[#f8fafc]'
          }`}
        >
          {!collapsed ? (
            <>
              <div
                className={`font-medium truncate ${
                  isSidebarDark ? 'text-[#f1f5f9]' : 'text-[#0f172a]'
                }`}
              >
                {user?.name}
              </div>
              <div className="truncate">{user?.email}</div>
              <div
                className={`mt-1 inline-block px-2 py-0.5 rounded font-mono text-[10px] ${
                  isSidebarDark
                    ? 'bg-[#1e293b] text-[#a5b4fc]'
                    : 'bg-[#f1f5f9] text-indigo-700'
                }`}
              >
                {user?.role}
              </div>
            </>
          ) : (
            <div
              title={`${user?.name} (${user?.role})`}
              className={`mx-auto h-8 w-8 rounded-full flex items-center justify-center font-semibold ${
                isSidebarDark ? 'bg-[#1e293b] text-[#a5b4fc]' : 'bg-[#f1f5f9] text-indigo-700'
              }`}
            >
              {user?.name?.slice(0, 2).toUpperCase() || 'U'}
            </div>
          )}
        </Link>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between shrink-0">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3 text-sm">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="md:hidden p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              title="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <Building2 className="h-4 w-4 text-indigo-600 shrink-0" />
            <span className="max-w-32 sm:max-w-none font-semibold text-slate-800 truncate">
              {erpContext?.company?.name || 'Company'}
            </span>
            <span className="text-slate-300 hidden sm:inline">|</span>
            <span className="text-slate-500 hidden sm:inline">
              {tr(language, 'Base Currency')}:{' '}
              <strong className="text-slate-800">
                {erpContext?.company?.baseCurrency || 'INR'}
              </strong>
            </span>
            <span className="text-slate-300 hidden md:inline">|</span>
            <span className="text-slate-500 hidden md:inline">
              {tr(language, 'Branches')}:{' '}
              <strong className="text-slate-800">{erpContext?.branches?.length || 0}</strong>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <div className="hidden md:block">
              <ChartCustomizerButton />
            </div>
            <div className="relative hidden sm:block" data-tour="notifications">
              <button
                type="button"
                onClick={() => setNotificationsOpen((open) => !open)}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                title="Notifications"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {APP_NOTIFICATIONS.filter((item) => !readIds.includes(item.id)).length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                    {APP_NOTIFICATIONS.filter((item) => !readIds.includes(item.id)).length}
                  </span>
                )}
              </button>
              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">Notifications</h3>
                    <button
                      type="button"
                      onClick={() => {
                        const ids = APP_NOTIFICATIONS.map((item) => item.id);
                        setReadIds(ids);
                        localStorage.setItem('erp_read_notifications', JSON.stringify(ids));
                      }}
                      className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {APP_NOTIFICATIONS.slice(0, 4).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          const ids = Array.from(new Set([...readIds, item.id]));
                          setReadIds(ids);
                          localStorage.setItem('erp_read_notifications', JSON.stringify(ids));
                          setNotificationsOpen(false);
                          navigate(item.path);
                        }}
                        className="block w-full px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">{item.title}</p>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{item.detail}</p>
                          </div>
                          <span className="shrink-0 text-[10px] text-slate-400">{item.time}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setNotificationsOpen(false);
                      navigate('/notifications');
                    }}
                    className="w-full border-t border-slate-100 px-4 py-3 text-center text-xs font-semibold text-indigo-600 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800"
                  >
                    View all notifications
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => navigate('/notifications')}
              className="relative sm:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300"
              aria-label="Notifications"
              title="Notifications"
            >
              <Bell className="h-4 w-4" />
              {APP_NOTIFICATIONS.filter((item) => !readIds.includes(item.id)).length > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                  {APP_NOTIFICATIONS.filter((item) => !readIds.includes(item.id)).length}
                </span>
              )}
            </button>
            {/* How to use guide trigger - desktop only */}
            <button
              type="button"
              data-tour="how-to-use"
              onClick={() => setTourOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
              title={tr(language, 'How to use')}
            >
              <HelpCircle className="h-3.5 w-3.5 text-indigo-600" />
              <span className="hidden sm:inline">{tr(language, 'How to use')}</span>
            </button>

            {/* Language Switcher (English / Arabic RTL) */}
            <button
              type="button"
              data-tour="language"
              role="group"
              aria-label="Switch language"
              onClick={() => setLanguage(language === 'en' ? 'ar' : 'en')}
              className="inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 sm:px-3 text-xs font-bold text-slate-700 shadow-sm transition hover:border-indigo-300 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-500"
              title={language === 'en' ? 'Switch to Arabic' : 'Switch to English'}
            >
              <Globe2 className="h-3.5 w-3.5 text-indigo-600" />
              <span>{language === 'en' ? 'EN' : 'AR'}</span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-600">/</span>
            </button>

            <div
              role="group"
              data-tour="theme"
              aria-label="Theme switcher"
              className="hidden sm:inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5"
            >
              <button
                type="button"
                onClick={() => setTheme('light')}
                aria-pressed={theme === 'light'}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition ${
                  theme === 'light'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Sun className="h-3.5 w-3.5 text-amber-500" />
                <span className="hidden sm:inline">{tr(language, 'Light')}</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                aria-pressed={theme === 'dark'}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition ${
                  theme === 'dark'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Moon className="h-3.5 w-3.5 text-indigo-400" />
                <span className="hidden sm:inline">{tr(language, 'Dark')}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              {tr(language, 'Sign Out')}
            </button>
          </div>
        </header>

        <main className="min-w-0 flex-1 p-3 pb-24 sm:p-4 sm:pb-24 lg:p-6 lg:pb-6">
          <Outlet />
        </main>
      </div>

      <nav
        className="no-print fixed inset-x-0 bottom-0 z-50 grid grid-cols-5 border-t border-slate-200 bg-white/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden dark:border-slate-700 dark:bg-slate-900/95"
        aria-label="Mobile navigation"
      >
        <NavLink
          to="/accounting/overview"
          className={({ isActive }) =>
            `flex min-h-16 flex-col items-center justify-center gap-1 text-[10px] font-semibold ${
              isActive ? 'text-indigo-600' : 'text-slate-500 dark:text-slate-400'
            }`
          }
        >
          <LayoutDashboard className="h-5 w-5" />
          <span>{tr(language, 'Overview')}</span>
        </NavLink>
        <NavLink
          to="/accounting/journals"
          className={({ isActive }) =>
            `flex min-h-16 flex-col items-center justify-center gap-1 text-[10px] font-semibold ${
              isActive ? 'text-indigo-600' : 'text-slate-500 dark:text-slate-400'
            }`
          }
        >
          <BookOpen className="h-5 w-5" />
          <span>{tr(language, 'Journals')}</span>
        </NavLink>
        <NavLink
          to="/erp/sales"
          className={({ isActive }) =>
            `flex min-h-16 flex-col items-center justify-center gap-1 text-[10px] font-semibold ${
              isActive ? 'text-indigo-600' : 'text-slate-500 dark:text-slate-400'
            }`
          }
        >
          <Receipt className="h-5 w-5" />
          <span>{tr(language, 'Sales')}</span>
        </NavLink>
        <NavLink
          to="/erp/purchases"
          className={({ isActive }) =>
            `flex min-h-16 flex-col items-center justify-center gap-1 text-[10px] font-semibold ${
              isActive ? 'text-indigo-600' : 'text-slate-500 dark:text-slate-400'
            }`
          }
        >
          <ShoppingCart className="h-5 w-5" />
          <span>{tr(language, 'Purchases')}</span>
        </NavLink>
        <NavLink
          to="/settings"
          className={({ isActive }) =>
            `flex min-h-16 flex-col items-center justify-center gap-1 text-[10px] font-semibold ${
              isActive ? 'text-indigo-600' : 'text-slate-500 dark:text-slate-400'
            }`
          }
        >
          <SlidersHorizontal className="h-5 w-5" />
          <span>{tr(language, 'Settings')}</span>
        </NavLink>
      </nav>

      <QuickTour
        open={tourOpen}
        onClose={() => setTourOpen(false)}
        onOpenWrittenGuide={() => setHelpOpen(true)}
      />
      <HowToUseModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
};
