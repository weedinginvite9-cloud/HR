import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { AuthPage } from './components/AuthPage';
import { Layout, PageKey } from './components/Layout';
import { DashboardPage } from './pages/DashboardPage';
import { EmployeesPage } from './pages/EmployeesPage';
import { AttendancePage } from './pages/AttendancePage';
import { LeavesPage } from './pages/LeavesPage';
import { PayrollPage } from './pages/PayrollPage';
import { ReportsPage } from './pages/ReportsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { supabase } from './lib/supabase';

function AppShell() {
  const { session, profile, loading, t } = useAuth();
  const [activePage, setActivePage] = useState<PageKey>('dashboard');
  const [unreadCount, setUnreadCount] = useState(0);

  const loadUnread = async () => {
    if (!session?.user?.id) return;
    const { count } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('is_read', false);
    setUnreadCount(count || 0);
  };

  useEffect(() => {
    if (profile) loadUnread();
  }, [profile]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500 text-sm">
        {t.common.loading}
      </div>
    );
  }

  if (!session || !profile) {
    return <AuthPage />;
  }

  return (
    <Layout activePage={activePage} onNavigate={setActivePage} unreadCount={unreadCount}>
      {activePage === 'dashboard' && <DashboardPage />}
      {activePage === 'employees' && <EmployeesPage />}
      {activePage === 'attendance' && <AttendancePage />}
      {activePage === 'leaves' && <LeavesPage />}
      {activePage === 'payroll' && <PayrollPage />}
      {activePage === 'reports' && <ReportsPage />}
      {activePage === 'notifications' && <NotificationsPage onUpdated={loadUnread} />}
    </Layout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
