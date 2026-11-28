import React, { useState } from 'react';
import {
  Bell,
  Building2,
  CalendarCheck,
  Clock,
  FileSpreadsheet,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export type PageKey =
  | 'dashboard'
  | 'employees'
  | 'attendance'
  | 'leaves'
  | 'payroll'
  | 'reports'
  | 'notifications';

interface LayoutProps {
  activePage: PageKey;
  onNavigate: (page: PageKey) => void;
  unreadCount: number;
  children: React.ReactNode;
}

export function Layout({ activePage, onNavigate, unreadCount, children }: LayoutProps) {
  const { profile, company, t, locale, setLocale, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { key: PageKey; label: string; icon: React.ReactNode }[] = [
    { key: 'dashboard', label: t.nav.dashboard, icon: <LayoutDashboard className="w-5 h-5" /> },
    { key: 'employees', label: t.nav.employees, icon: <Users className="w-5 h-5" /> },
    { key: 'attendance', label: t.nav.attendance, icon: <Clock className="w-5 h-5" /> },
    { key: 'leaves', label: t.nav.leaves, icon: <CalendarCheck className="w-5 h-5" /> },
    { key: 'payroll', label: t.nav.payroll, icon: <Wallet className="w-5 h-5" /> },
    { key: 'reports', label: t.nav.reports, icon: <FileSpreadsheet className="w-5 h-5" /> },
    { key: 'notifications', label: t.nav.notifications, icon: <Bell className="w-5 h-5" /> },
  ];

  const handleNav = (key: PageKey) => {
    onNavigate(key);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 z-30 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 start-0 z-40 w-64 bg-white border-e border-slate-200 flex flex-col transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : 'max-lg:hidden'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200">
          <div className="flex items-center gap-2 text-indigo-700 font-bold">
            <Building2 className="w-6 h-6 shrink-0" />
            <span className="truncate text-sm">{company?.name || t.appTitle}</span>
          </div>
          <button
            type="button"
            className="lg:hidden p-1 text-slate-500"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active = activePage === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNav(item.key)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                  active
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3">
                  {item.icon}
                  {item.label}
                </span>
                {item.key === 'notifications' && unreadCount > 0 && (
                  <span className="px-2 py-0.5 text-xs rounded-full bg-rose-500 text-white">
                    {unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="text-xs">
            <div className="font-semibold text-slate-800 truncate">{profile?.full_name}</div>
            <div className="text-slate-500">
              {profile ? t.roles[profile.role] : ''}
            </div>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="w-4 h-4" />
            {t.auth.signOut}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-600"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h2 className="font-bold text-slate-800 text-base sm:text-lg">
              {navItems.find((n) => n.key === activePage)?.label}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
            >
              <Globe className="w-4 h-4" />
              {locale === 'ar' ? 'English' : 'العربية'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="relative p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600"
              aria-label={t.nav.notifications}
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -end-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
