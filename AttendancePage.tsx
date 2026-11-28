import React, { useEffect, useState } from 'react';
import { LogIn, LogOut } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { AttendanceLog, AttendanceStatus, Employee } from '../types/database';

export function AttendancePage() {
  const { profile, company, employee, t, locale } = useAuth();
  const isHrOrManager = profile?.role === 'hr' || profile?.role === 'manager';

  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [manualForm, setManualForm] = useState({
    employee_id: '',
    work_date: new Date().toISOString().slice(0, 10),
    status: 'present' as AttendanceStatus,
    late_minutes: 0,
    notes: '',
  });

  const loadData = async () => {
    const [{ data: logRows }, { data: empRows }] = await Promise.all([
      supabase.from('attendance_logs').select('*').order('work_date', { ascending: false }).limit(100),
      supabase.from('employees').select('*').eq('is_active', true),
    ]);
    setLogs((logRows as AttendanceLog[]) || []);
    setEmployees((empRows as Employee[]) || []);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCheckIn = async () => {
    if (!company || !employee) return;
    const today = new Date().toISOString().slice(0, 10);
    await supabase.from('attendance_logs').upsert(
      {
        company_id: company.id,
        employee_id: employee.id,
        work_date: today,
        check_in: new Date().toISOString(),
        status: 'missing_punch',
      },
      { onConflict: 'employee_id,work_date' }
    );
    loadData();
  };

  const handleCheckOut = async () => {
    if (!employee) return;
    const today = new Date().toISOString().slice(0, 10);
    await supabase
      .from('attendance_logs')
      .update({ check_out: new Date().toISOString(), status: 'present' })
      .eq('employee_id', employee.id)
      .eq('work_date', today);
    loadData();
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company || !manualForm.employee_id) return;
    await supabase.from('attendance_logs').upsert(
      {
        company_id: company.id,
        employee_id: manualForm.employee_id,
        work_date: manualForm.work_date,
        status: manualForm.status,
        late_minutes: Number(manualForm.late_minutes),
        notes: manualForm.notes.trim() || null,
      },
      { onConflict: 'employee_id,work_date' }
    );
    setManualForm({ ...manualForm, late_minutes: 0, notes: '' });
    loadData();
  };

  const filtered = statusFilter === 'all' ? logs : logs.filter((l) => l.status === statusFilter);

  return (
    <div className="space-y-6">
      {employee && (
        <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleCheckIn}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
          >
            <LogIn className="w-4 h-4" />
            {locale === 'ar' ? 'تسجيل حضور' : 'Check In'}
          </button>
          <button
            type="button"
            onClick={handleCheckOut}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold"
          >
            <LogOut className="w-4 h-4" />
            {locale === 'ar' ? 'تسجيل انصراف' : 'Check Out'}
          </button>
        </div>
      )}

      {isHrOrManager && (
        <form
          onSubmit={handleManualSubmit}
          className="bg-white p-4 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
        >
          <div>
            <label className="block text-xs text-slate-600 mb-1">
              {locale === 'ar' ? 'الموظف' : 'Employee'}
            </label>
            <select
              required
              value={manualForm.employee_id}
              onChange={(e) => setManualForm({ ...manualForm, employee_id: e.target.value })}
              className="w-full px-2 py-2 rounded-lg border border-slate-300 text-sm"
            >
              <option value="">--</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.full_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">{t.common.date}</label>
            <input
              type="date"
              required
              value={manualForm.work_date}
              onChange={(e) => setManualForm({ ...manualForm, work_date: e.target.value })}
              className="w-full px-2 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">{t.common.status}</label>
            <select
              value={manualForm.status}
              onChange={(e) =>
                setManualForm({ ...manualForm, status: e.target.value as AttendanceStatus })
              }
              className="w-full px-2 py-2 rounded-lg border border-slate-300 text-sm"
            >
              <option value="present">{t.statuses.present}</option>
              <option value="late">{t.statuses.late}</option>
              <option value="absent">{t.statuses.absent}</option>
              <option value="missing_punch">{t.statuses.missing_punch}</option>
              <option value="leave">{t.statuses.leave}</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">
              {locale === 'ar' ? 'دقائق التأخير' : 'Late (min)'}
            </label>
            <input
              type="number"
              min={0}
              value={manualForm.late_minutes}
              onChange={(e) =>
                setManualForm({ ...manualForm, late_minutes: Number(e.target.value) })
              }
              className="w-full px-2 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">{t.common.notes}</label>
            <input
              type="text"
              value={manualForm.notes}
              onChange={(e) => setManualForm({ ...manualForm, notes: e.target.value })}
              className="w-full px-2 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium"
          >
            {t.common.save}
          </button>
        </form>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-bold text-slate-800">{t.nav.attendance}</h3>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
          >
            <option value="all">{t.common.all}</option>
            <option value="present">{t.statuses.present}</option>
            <option value="late">{t.statuses.late}</option>
            <option value="absent">{t.statuses.absent}</option>
            <option value="missing_punch">{t.statuses.missing_punch}</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-start">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="p-3 text-start">{locale === 'ar' ? 'الموظف' : 'Employee'}</th>
                <th className="p-3 text-start">{t.common.date}</th>
                <th className="p-3 text-start">{locale === 'ar' ? 'الحضور' : 'Check In'}</th>
                <th className="p-3 text-start">{locale === 'ar' ? 'الانصراف' : 'Check Out'}</th>
                <th className="p-3 text-start">{locale === 'ar' ? 'تأخير (د)' : 'Late (m)'}</th>
                <th className="p-3 text-start">{t.common.status}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-slate-400">
                    {t.common.noData}
                  </td>
                </tr>
              ) : (
                filtered.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="p-3 font-medium">
                      {employees.find((e) => e.id === log.employee_id)?.full_name || '—'}
                    </td>
                    <td className="p-3">{log.work_date}</td>
                    <td className="p-3 text-xs">
                      {log.check_in ? new Date(log.check_in).toLocaleTimeString() : '—'}
                    </td>
                    <td className="p-3 text-xs">
                      {log.check_out ? new Date(log.check_out).toLocaleTimeString() : '—'}
                    </td>
                    <td className="p-3">{log.late_minutes}</td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded-full text-xs bg-slate-100 text-slate-700">
                        {t.statuses[log.status]}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
