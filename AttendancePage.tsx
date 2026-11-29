import React, { useEffect, useState } from 'react';
import { LogIn, LogOut } from 'lucide-react';
import { supabase } from './supabase';
import { useAuth } from './AuthContext';
import { AttendanceLog, AttendanceStatus, Employee } from './database';

export function AttendancePage() {
  const { profile, company, employee, t, locale } = useAuth();
  const isHrOrManager = profile?.role === 'hr' || profile?.role === 'manager';
  const geofenceReady = company?.geofence_enabled !== false && company?.geofence_latitude != null && company?.geofence_longitude != null;
  const [attendanceBusy, setAttendanceBusy] = useState(false);
  const [attendanceMessage, setAttendanceMessage] = useState('');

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

  const recordAttendance = async (action: 'employee_check_in' | 'employee_check_out') => {
    if (!employee || !company) return;
    if (!geofenceReady) {
      setAttendanceMessage(locale === 'ar' ? 'لم تحدد الموارد البشرية موقع الكافيه بعد.' : 'HR has not configured the cafe location yet.');
      return;
    }
    if (!navigator.geolocation) {
      setAttendanceMessage(locale === 'ar' ? 'المتصفح لا يدعم تحديد الموقع.' : 'This browser does not support location access.');
      return;
    }
    setAttendanceBusy(true);
    setAttendanceMessage('');
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true, timeout: 20000, maximumAge: 0
        });
      });
      const { latitude, longitude, accuracy } = position.coords;
      const { error } = await supabase.rpc(action, {
        p_latitude: latitude,
        p_longitude: longitude,
        p_accuracy_m: accuracy
      });
      if (error) throw error;
      setAttendanceMessage(locale === 'ar' ? 'تم تسجيل العملية بنجاح.' : 'Attendance action recorded successfully.');
      await loadData();
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message.includes('OUTSIDE_GEOFENCE')) {
        setAttendanceMessage(locale === 'ar' ? 'أنت خارج النطاق الجغرافي للكافيه. لا يمكن تسجيل الحضور أو الانصراف من هذا المكان.' : 'You are outside the cafe geofence. Attendance cannot be recorded from this location.');
      } else if (message.includes('GEOFENCE_DISABLED')) {
        setAttendanceMessage(locale === 'ar' ? 'نطاق الحضور غير مفعّل. تواصل مع الموارد البشرية لضبط موقع الكافيه.' : 'The attendance geofence is disabled. Ask HR to configure the cafe location.');
      } else if (message.includes('GEOFENCE_NOT_CONFIGURED')) {
        setAttendanceMessage(locale === 'ar' ? 'لم تحدد الموارد البشرية موقع الكافيه بعد.' : 'The cafe geofence has not been configured.');
      } else if (message.includes('LOCATION_ACCURACY_TOO_LOW') || message.includes('دقة الموقع ضعيفة')) {
        setAttendanceMessage(locale === 'ar' ? 'دقة تحديد الموقع غير كافية. فعّل GPS وحاول مرة أخرى.' : 'Location accuracy is insufficient. Enable GPS and retry.');
      } else if (error && typeof error === 'object' && 'code' in error && Number((error as { code?: number }).code) === 1) {
        setAttendanceMessage(locale === 'ar' ? 'يجب السماح للموقع بالوصول إلى GPS لتسجيل الحضور.' : 'Allow location access to record attendance.');
      } else {
        setAttendanceMessage(locale === 'ar' ? 'تعذر تسجيل العملية. تأكد من الموقع وحاول مرة أخرى.' : 'Attendance could not be recorded. Check your location and try again.');
      }
    } finally {
      setAttendanceBusy(false);
    }
  };

  const handleCheckIn = () => recordAttendance('employee_check_in');
  const handleCheckOut = () => recordAttendance('employee_check_out');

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
            disabled={attendanceBusy || !geofenceReady}
            onClick={handleCheckIn}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
          >
            <LogIn className="w-4 h-4" />
            {locale === 'ar' ? 'تسجيل حضور' : 'Check In'}
          </button>
          <button
            type="button"
            disabled={attendanceBusy || !geofenceReady}
            onClick={handleCheckOut}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold disabled:opacity-50"
          >
            <LogOut className="w-4 h-4" />
            {locale === 'ar' ? 'تسجيل انصراف' : 'Check Out'}
          </button>
          <p className="basis-full text-xs text-slate-500">
            {geofenceReady
              ? (locale === 'ar' ? `النطاق المسموح: ${company?.geofence_radius_m || 150} متر من موقع الكافيه.` : `Allowed range: ${company?.geofence_radius_m || 150} meters from the cafe.`)
              : (locale === 'ar' ? 'تسجيل الحضور متاح بعد أن تحدد الموارد البشرية موقع الكافيه.' : 'Attendance is available after HR configures the cafe location.')}
          </p>
          {attendanceMessage && <p className="basis-full text-sm text-indigo-700" role="status">{attendanceMessage}</p>}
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
