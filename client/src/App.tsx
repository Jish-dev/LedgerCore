import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { AccountingOverviewPage } from './pages/AccountingOverviewPage';
import { BookSettingsPage } from './pages/BookSettingsPage';
import { ChartOfAccountsPage } from './pages/ChartOfAccountsPage';
import { CutoverPage } from './pages/CutoverPage';
import { ExpensesAssetsPage } from './pages/ExpensesAssetsPage';
import { FinancialReportsPage } from './pages/FinancialReportsPage';
import { JournalsPage } from './pages/JournalsPage';
import { LoginPage } from './pages/LoginPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ManualJournalsPage } from './pages/ManualJournalsPage';
import { PeriodsPage } from './pages/PeriodsPage';
import { PurchasesPage } from './pages/PurchasesPage';
import { ReconciliationPage } from './pages/ReconciliationPage';
import { SalesPage } from './pages/SalesPage';
import { UserSettingsPage } from './pages/UserSettingsPage';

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
              <Route path="accounting/overview" element={<AccountingOverviewPage />} />
              <Route path="accounting/coa" element={<ChartOfAccountsPage />} />
              <Route path="accounting/journals" element={<JournalsPage />} />
              <Route path="accounting/manual-journals" element={<ManualJournalsPage />} />
              <Route path="accounting/periods" element={<PeriodsPage />} />
              <Route path="accounting/reports" element={<FinancialReportsPage />} />
              <Route path="accounting/reconciliation" element={<ReconciliationPage />} />
              <Route path="accounting/settings" element={<BookSettingsPage />} />
              <Route path="accounting/cutover" element={<CutoverPage />} />
              <Route path="erp/sales" element={<SalesPage />} />
              <Route path="erp/purchases" element={<PurchasesPage />} />
              <Route path="erp/expenses" element={<ExpensesAssetsPage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="settings" element={<UserSettingsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/accounting/overview" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App;

