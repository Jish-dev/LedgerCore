import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { LoginPage } from './pages/LoginPage';

const AccountingOverviewPage = lazy(() => import('./pages/AccountingOverviewPage').then((m) => ({ default: m.AccountingOverviewPage })));
const BookSettingsPage = lazy(() => import('./pages/BookSettingsPage').then((m) => ({ default: m.BookSettingsPage })));
const ChartOfAccountsPage = lazy(() => import('./pages/ChartOfAccountsPage').then((m) => ({ default: m.ChartOfAccountsPage })));
const CutoverPage = lazy(() => import('./pages/CutoverPage').then((m) => ({ default: m.CutoverPage })));
const ExpensesAssetsPage = lazy(() => import('./pages/ExpensesAssetsPage').then((m) => ({ default: m.ExpensesAssetsPage })));
const FinancialReportsPage = lazy(() => import('./pages/FinancialReportsPage').then((m) => ({ default: m.FinancialReportsPage })));
const JournalsPage = lazy(() => import('./pages/JournalsPage').then((m) => ({ default: m.JournalsPage })));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage })));
const ManualJournalsPage = lazy(() => import('./pages/ManualJournalsPage').then((m) => ({ default: m.ManualJournalsPage })));
const PeriodsPage = lazy(() => import('./pages/PeriodsPage').then((m) => ({ default: m.PeriodsPage })));
const PurchasesPage = lazy(() => import('./pages/PurchasesPage').then((m) => ({ default: m.PurchasesPage })));
const ReconciliationPage = lazy(() => import('./pages/ReconciliationPage').then((m) => ({ default: m.ReconciliationPage })));
const SalesPage = lazy(() => import('./pages/SalesPage').then((m) => ({ default: m.SalesPage })));
const UserSettingsPage = lazy(() => import('./pages/UserSettingsPage').then((m) => ({ default: m.UserSettingsPage })));

const RouteLoading = () => (
  <div className="min-h-[40vh] flex items-center justify-center text-sm text-slate-500">
    Loading...
  </div>
);

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        Loading LedgerCore ERP...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/accounting/overview" replace />} />
              <Route path="accounting/overview" element={<Suspense fallback={<RouteLoading />}><AccountingOverviewPage /></Suspense>} />
              <Route path="accounting/coa" element={<Suspense fallback={<RouteLoading />}><ChartOfAccountsPage /></Suspense>} />
              <Route path="accounting/journals" element={<Suspense fallback={<RouteLoading />}><JournalsPage /></Suspense>} />
              <Route path="accounting/manual-journals" element={<Suspense fallback={<RouteLoading />}><ManualJournalsPage /></Suspense>} />
              <Route path="accounting/periods" element={<Suspense fallback={<RouteLoading />}><PeriodsPage /></Suspense>} />
              <Route path="accounting/reports" element={<Suspense fallback={<RouteLoading />}><FinancialReportsPage /></Suspense>} />
              <Route path="accounting/reconciliation" element={<Suspense fallback={<RouteLoading />}><ReconciliationPage /></Suspense>} />
              <Route path="accounting/settings" element={<Suspense fallback={<RouteLoading />}><BookSettingsPage /></Suspense>} />
              <Route path="accounting/cutover" element={<Suspense fallback={<RouteLoading />}><CutoverPage /></Suspense>} />
              <Route path="erp/sales" element={<Suspense fallback={<RouteLoading />}><SalesPage /></Suspense>} />
              <Route path="erp/purchases" element={<Suspense fallback={<RouteLoading />}><PurchasesPage /></Suspense>} />
              <Route path="erp/expenses" element={<Suspense fallback={<RouteLoading />}><ExpensesAssetsPage /></Suspense>} />
              <Route path="notifications" element={<Suspense fallback={<RouteLoading />}><NotificationsPage /></Suspense>} />
              <Route path="settings" element={<Suspense fallback={<RouteLoading />}><UserSettingsPage /></Suspense>} />
            </Route>
            <Route path="*" element={<Navigate to="/accounting/overview" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App;

