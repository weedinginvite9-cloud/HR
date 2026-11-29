import React, { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { supabase } from './supabase';
import { useAuth } from './AuthContext';
import { Employee, LeaveRequest, RequestStatus } from './database';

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
  const [certificateFile, setCertificateFile] = useState<File | null>(null);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState('');
  const [certificateLinks, setCertificateLinks] = useState<Record<string, string>>({});
  const [certificateBusy, setCertificateBusy] = useState<string | null>(null);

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
    if (!company || !employee || submitBusy) return;
    setActionMessage('');
    const needsCertificate = /(مرض|sick)/i.test(form.leave_type);
    if (needsCertificate && !certificateFile) {
      setActionMessage(locale === 'ar' ? 'الشهادة الطبية مطلوبة لطلب الإجازة المرضية.' : 'A medical certificate is required for sick leave.');
      return;
    }
    if (certificateFile) {
      const allowed = ['application/pdf', 'image/jpeg', 'image/png'];
      if (!allowed.includes(certificateFile.type)) {
        setActionMessage(locale === 'ar' ? 'نوع الملف غير مدعوم. استخدم PDF أو JPG أو PNG.' : 'Unsupported file type. Use PDF, JPG or PNG.');
        return;
      }
      if (certificateFile.size > 5 * 1024 * 1024) {
        setActionMessage(locale === 'ar' ? 'حجم الشهادة يجب ألا يتجاوز 5 ميجابايت.' : 'Certificate must be 5 MB or smaller.');
        return;
      }
    }
    setSubmitBusy(true);
    let uploadedPath: string | null = null;
    try {
      if (certificateFile) {
        const safeName = certificateFile.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100);
        uploadedPath = company.id + '/' + employee.id + '/' + crypto.randomUUID() + '-' + safeName;
        const { error: uploadError } = await supabase.storage
          .from('medical-certificates')
          .upload(uploadedPath, certificateFile, { contentType: certificateFile.type, upsert: false });
        if (uploadError) throw uploadError;
      }
      const { data: createdRequest, error: insertError } = await supabase
        .from('leave_requests')
        .insert({
          company_id: company.id,
          employee_id: employee.id,
          leave_type: form.leave_type.trim(),
          start_date: form.start_date,
          end_date: form.end_date,
          days_count: Number(form.days_count),
          reason: form.reason.trim() || null,
          medical_certificate_path: uploadedPath,
        })
        .select('id')
        .single();
      if (insertError) throw insertError;
      setForm({ leave_type: '', start_date: '', end_date: '', days_count: 1, reason: '' });
      setCertificateFile(null);
      await loadData();

      const { data: mailResult, error: mailError } = await supabase.functions.invoke('send-leave-email', {
        body: { request_id: createdRequest.id, event: 'submitted' },
      });
      if (mailError || mailResult?.email_sent !== true) {
        setActionMessage(locale === 'ar'
          ? 'تم حفظ طلب الإجازة' + (uploadedPath ? ' والشهادة' : '') + '، لكن لم يتم تأكيد إرسال بريد الموارد البشرية.'
          : 'Leave request' + (uploadedPath ? ' and certificate' : '') + ' saved, but HR email delivery was not confirmed.');
      } else {
        setActionMessage(locale === 'ar' ? 'تم إرسال طلب الإجازة وإشعار الموارد البشرية.' : 'Leave request submitted and HR notified.');
      }
    } catch (error) {
      if (uploadedPath) {
        await supabase.storage.from('medical-certificates').remove([uploadedPath]);
      }
      const message = error instanceof Error ? error.message : '';
      setActionMessage(locale === 'ar' ? 'تعذر حفظ طلب الإجازة: ' + (message || 'حاول مرة أخرى.') : 'Could not save leave request: ' + (message || 'Please try again.'));
    } finally {
      setSubmitBusy(false);
    }
  };

  const reviewRequest = async (id: string, status: RequestStatus) => {
    if (!profile) return;
    setActionMessage('');
    const { error } = await supabase
      .from('leave_requests')
      .update({ status, reviewed_by: profile.id, reviewed_at: new Date().toISOString() })
      .eq('id', id);
    if (error) {
      setActionMessage(locale === 'ar' ? 'تعذر تحديث الطلب: ' + error.message : 'Could not update request: ' + error.message);
      return;
    }
    await loadData();
    const { data: mailResult, error: mailError } = await supabase.functions.invoke('send-leave-email', {
      body: { request_id: id, event: 'reviewed' },
    });
    if (mailError || mailResult?.email_sent !== true) {
      setActionMessage(locale === 'ar' ? 'تم تحديث حالة الطلب، لكن لم يتم تأكيد إرسال إشعار البريد للموظف.' : 'Request status updated, but employee email delivery was not confirmed.');
    } else {
      setActionMessage(locale === 'ar' ? 'تم تحديث حالة الطلب وإرسال الإشعار للموظف.' : 'Request updated and employee notified.');
    }
  };

  const loadCertificateLink = async (requestId: string, path: string) => {
    setCertificateBusy(requestId);
    const { data, error } = await supabase.storage.from('medical-certificates').createSignedUrl(path, 15 * 60);
    if (error || !data?.signedUrl) {
      setActionMessage(locale === 'ar' ? 'تعذر فتح الشهادة الطبية.' : 'Could not open the medical certificate.');
    } else {
      setCertificateLinks((current) => ({ ...current, [requestId]: data.signedUrl }));
    }
    setCertificateBusy(null);
  };
  return (
    <div className="space-y-6">
      {actionMessage && <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700" role="status">{actionMessage}</p>}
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
          <div className="lg:col-span-2">
            <label className="block text-xs text-slate-600 mb-1">
              {locale === 'ar' ? 'الشهادة الطبية (مطلوبة للإجازة المرضية)' : 'Medical certificate (required for sick leave)'}
            </label>
            <input
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              required={/(مرض|sick)/i.test(form.leave_type)}
              onChange={(e) => setCertificateFile(e.target.files?.[0] || null)}
              className="w-full text-xs file:me-2 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2"
            />
            <p className="mt-1 text-[11px] text-slate-400">{locale === 'ar' ? 'PDF أو JPG أو PNG — حد أقصى 5 ميجابايت' : 'PDF, JPG or PNG — maximum 5 MB'}</p>
          </div>
          <button
            type="submit"
            disabled={submitBusy}
            className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium disabled:opacity-50"
          >
            {submitBusy ? (locale === 'ar' ? 'جارٍ الإرسال...' : 'Submitting...') : t.common.add}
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
                <th className="p-3 text-start">{locale === 'ar' ? 'الشهادة' : 'Certificate'}</th>
                {canReview && <th className="p-3 text-start">{t.common.actions}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {requests.length === 0 ? (
                <tr>
                  <td colSpan={canReview ? 7 : 6} className="p-6 text-center text-slate-400">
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
                    <td className="p-3">
                      {req.medical_certificate_path ? (
                        certificateLinks[req.id] ? (
                          <a href={certificateLinks[req.id]} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline text-xs">
                            {locale === 'ar' ? 'فتح الشهادة' : 'Open certificate'}
                          </a>
                        ) : (
                          <button type="button" disabled={certificateBusy === req.id}
                            onClick={() => loadCertificateLink(req.id, req.medical_certificate_path!)}
                            className="text-indigo-600 hover:underline text-xs disabled:opacity-50">
                            {certificateBusy === req.id ? (locale === 'ar' ? 'جارٍ التجهيز...' : 'Preparing...') : (locale === 'ar' ? 'عرض الشهادة' : 'View certificate')}
                          </button>
                        )
                      ) : <span className="text-slate-400">—</span>}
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
