import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './AuthContext';
import { AuthPage } from './AuthPage';
import { Layout, PageKey } from './Layout';
import { DashboardPage } from './DashboardPage';
import { EmployeesPage } from './EmployeesPage';
import { AttendancePage } from './AttendancePage';
import { LeavesPage } from './LeavesPage';
import { PayrollPage } from './PayrollPage';
import { ReportsPage } from './ReportsPage';
import { NotificationsPage } from './NotificationsPage';
import { supabase } from './supabase';

function AppShell() {
  const { session, profile, loading, t } = useAuth();
  const [activePage, setActivePage] = useState<PageKey>('dashboard');
  const [unreadCount, setUnreadCount] = useState(0);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setIsPasswordRecovery(true);
    });
    return () => subscription.unsubscribe();
  }, []);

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

  if (isPasswordRecovery) {
    return (
      <AuthPage
        initialPasswordRecovery
        onPasswordRecoveryComplete={() => setIsPasswordRecovery(false)}
      />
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
