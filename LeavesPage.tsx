import React, { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Employee, LeaveRequest, RequestStatus } from '../types/database';

export function LeavesPage() {
  const { profile, company, employee, t, locale } = useAuth();
  const canReview = profile?.role === 'hr' || profile?.role === 'manager';

  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [form, setForm] = useState({
    leave_type: '',
    start_date: '',
    end_date: '',
    days_count: 1,
    reason: '',
  });

  const loadData = async () => {
    const [{ data: reqs }, { data: emps }] = await Promise.all([
      supabase.from('leave_requests').select('*').order('created_at', { ascending: false }),
      supabase.from('employees').select('*'),
    ]);
    setRequests((reqs as LeaveRequest[]) || []);
    setEmployees((emps as Employee[]) || []);
  };

  useEffect(() => {
    loadData();
  }, []);

  const submitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company || !employee) return;
    await supabase.from('leave_requests').insert({
      company_id: company.id,
      employee_id: employee.id,
      leave_type: form.leave_type.trim(),
      start_date: form.start_date,
      end_date: form.end_date,
      days_count: Number(form.days_count),
      reason: form.reason.trim() || null,
    });
    setForm({ leave_type: '', start_date: '', end_date: '', days_count: 1, reason: '' });
    loadData();
  };

  const reviewRequest = async (id: string, status: RequestStatus) => {
    if (!profile) return;
    await supabase
      .from('leave_requests')
      .update({ status, reviewed_by: profile.id, reviewed_at: new Date().toISOString() })
      .eq('id', id);
    loadData();
  };

  return (
    <div className="space-y-6">
      {employee && (
        <form
          onSubmit={submitRequest}
          className="bg-white p-4 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
        >
          <div>
            <label className="block text-xs text-slate-600 mb-1">
              {locale === 'ar' ? 'نوع الإجازة' : 'Leave Type'}
            </label>
            <input
              type="text"
              required
              placeholder={locale === 'ar' ? 'سنوية / مرضية' : 'Annual / Sick'}
              value={form.leave_type}
              onChange={(e) => setForm({ ...form, leave_type: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">
              {locale === 'ar' ? 'من تاريخ' : 'Start Date'}
            </label>
            <input
              type="date"
              required
              value={form.start_date}
              onChange={(e) => setForm({ ...form, start_date: e.target.value })}
              className="w-full px-2 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">
              {locale === 'ar' ? 'إلى تاريخ' : 'End Date'}
            </label>
            <input
              type="date"
              required
              value={form.end_date}
              onChange={(e) => setForm({ ...form, end_date: e.target.value })}
              className="w-full px-2 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">
              {locale === 'ar' ? 'عدد الأيام' : 'Days'}
            </label>
            <input
              type="number"
              min={1}
              required
              value={form.days_count}
              onChange={(e) => setForm({ ...form, days_count: Number(e.target.value) })}
              className="w-full px-2 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">
              {locale === 'ar' ? 'السبب' : 'Reason'}
            </label>
            <input
              type="text"
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium"
          >
            {t.common.add}
          </button>
        </form>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200">
          <h3 className="font-bold text-slate-800">{t.nav.leaves}</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-start">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="p-3 text-start">{locale === 'ar' ? 'الموظف' : 'Employee'}</th>
                <th className="p-3 text-start">{locale === 'ar' ? 'النوع' : 'Type'}</th>
                <th className="p-3 text-start">{locale === 'ar' ? 'الفترة' : 'Period'}</th>
                <th className="p-3 text-start">{locale === 'ar' ? 'الأيام' : 'Days'}</th>
                <th className="p-3 text-start">{t.common.status}</th>
                {canReview && <th className="p-3 text-start">{t.common.actions}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {requests.length === 0 ? (
                <tr>
                  <td colSpan={canReview ? 6 : 5} className="p-6 text-center text-slate-400">
                    {t.common.noData}
                  </td>
                </tr>
              ) : (
                requests.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50">
                    <td className="p-3 font-medium">
                      {employees.find((e) => e.id === req.employee_id)?.full_name || '—'}
                    </td>
                    <td className="p-3">{req.leave_type}</td>
                    <td className="p-3 text-xs">
                      {req.start_date} → {req.end_date}
                    </td>
                    <td className="p-3">{req.days_count}</td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded-full text-xs bg-slate-100">
                        {t.statuses[req.status]}
                      </span>
                    </td>
                    {canReview && (
                      <td className="p-3">
                        {req.status === 'pending' && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => reviewRequest(req.id, 'approved')}
                              className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              title={t.common.approve}
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => reviewRequest(req.id, 'rejected')}
                              className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100"
                              title={t.common.reject}
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    )}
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
