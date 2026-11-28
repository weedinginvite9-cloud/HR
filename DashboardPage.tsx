import { useEffect, useState } from 'react';
import { AlertTriangle, CalendarClock, Clock, Users } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

export function DashboardPage() {
  const { locale } = useAuth();
  const [stats, setStats] = useState({
    employees: 0,
    presentToday: 0,
    missingOrLateToday: 0,
    pendingLeaves: 0,
  });

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    Promise.all([
      supabase.from('employees').select('id', { count: 'exact', head: true }).eq('is_active', true),
      supabase
        .from('attendance_logs')
        .select('id', { count: 'exact', head: true })
        .eq('work_date', today)
        .eq('status', 'present'),
      supabase
        .from('attendance_logs')
        .select('id', { count: 'exact', head: true })
        .eq('work_date', today)
        .in('status', ['late', 'missing_punch', 'absent']),
      supabase
        .from('leave_requests')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pending'),
    ]).then(([empRes, presRes, issueRes, leaveRes]) => {
      setStats({
        employees: empRes.count || 0,
        presentToday: presRes.count || 0,
        missingOrLateToday: issueRes.count || 0,
        pendingLeaves: leaveRes.count || 0,
      });
    });
  }, []);

  const cards = [
    {
      label: locale === 'ar' ? 'الموظفون النشطون' : 'Active Employees',
      value: stats.employees,
      icon: <Users className="w-5 h-5 text-indigo-600" />,
      bg: 'bg-indigo-50',
    },
    {
      label: locale === 'ar' ? 'حضور اليوم' : 'Present Today',
      value: stats.presentToday,
      icon: <Clock className="w-5 h-5 text-emerald-600" />,
      bg: 'bg-emerald-50',
    },
    {
      label: locale === 'ar' ? 'تأخير / بصمة مفقودة / غياب' : 'Late / Missing / Absent',
      value: stats.missingOrLateToday,
      icon: <AlertTriangle className="w-5 h-5 text-amber-600" />,
      bg: 'bg-amber-50',
    },
    {
      label: locale === 'ar' ? 'طلبات إجازة معلقة' : 'Pending Leave Requests',
      value: stats.pendingLeaves,
      icon: <CalendarClock className="w-5 h-5 text-rose-600" />,
      bg: 'bg-rose-50',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((card) => (
        <div
          key={card.label}
          className="bg-white rounded-2xl border border-slate-200 p-5 flex items-center justify-between shadow-sm"
        >
          <div>
            <p className="text-xs font-medium text-slate-500">{card.label}</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">{card.value}</p>
          </div>
          <div className={`w-11 h-11 rounded-xl ${card.bg} flex items-center justify-center`}>
            {card.icon}
          </div>
        </div>
      ))}
    </div>
  );
}
