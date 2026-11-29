import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { supabase } from './supabase';
import { useAuth } from './AuthContext';
import { Department, Employee, Shift } from './database';

export function EmployeesPage() {
  const { profile, company, t, locale, refreshProfile } = useAuth();
  const isHr = profile?.role === 'hr';

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [search, setSearch] = useState('');
  const [geofenceRadius, setGeofenceRadius] = useState(150);
  const [geofenceBusy, setGeofenceBusy] = useState(false);
  const [geofenceMessage, setGeofenceMessage] = useState('');
  const [employeeInviteBusy, setEmployeeInviteBusy] = useState(false);
  const [employeeInviteMessage, setEmployeeInviteMessage] = useState('');

  // Forms
  const [deptName, setDeptName] = useState('');
  const [shiftForm, setShiftForm] = useState({
    name: '',
    start_time: '09:00',
    end_time: '17:00',
    grace_minutes: 15,
  });
  const [empForm, setEmpForm] = useState({
    employee_code: '',
    email: '',
    full_name: '',
    job_title: '',
    phone: '',
    department_id: '',
    shift_id: '',
  });

  const loadData = async () => {
    const [{ data: emps }, { data: depts }, { data: shs }] = await Promise.all([
      supabase.from('employees').select('*').order('created_at', { ascending: false }),
      supabase.from('departments').select('*').order('name'),
      supabase.from('shifts').select('*').order('name'),
    ]);
    setEmployees((emps as Employee[]) || []);
    setDepartments((depts as Department[]) || []);
    setShifts((shs as Shift[]) || []);
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (company?.geofence_radius_m) setGeofenceRadius(company.geofence_radius_m);
  }, [company?.id, company?.geofence_radius_m]);

  const saveGeofence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company) return;
    if (geofenceRadius < 50 || geofenceRadius > 2000) {
      setGeofenceMessage(locale === 'ar' ? 'نصف القطر يجب أن يكون بين 50 و2000 متر.' : 'Radius must be between 50 and 2000 meters.');
      return;
    }
    if (!navigator.geolocation) {
      setGeofenceMessage(locale === 'ar' ? 'المتصفح لا يدعم تحديد الموقع.' : 'Geolocation is not supported by this browser.');
      return;
    }
    setGeofenceBusy(true);
    setGeofenceMessage('');
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true, timeout: 20000, maximumAge: 0
        });
      });
      if (position.coords.accuracy > 150) {
        throw new Error(locale === 'ar' ? 'دقة الموقع ضعيفة. فعّل GPS وحاول مرة أخرى من داخل الكافيه.' : 'Location accuracy is too low. Enable GPS and retry inside the cafe.');
      }
      const { error } = await supabase.from('companies').update({
        geofence_latitude: position.coords.latitude,
        geofence_longitude: position.coords.longitude,
        geofence_radius_m: geofenceRadius,
        geofence_enabled: true
      }).eq('id', company.id);
      if (error) throw error;
      await refreshProfile();
      setGeofenceMessage(locale === 'ar' ? 'تم حفظ موقع الكافيه ونطاق الحضور بنجاح.' : 'Cafe location and attendance radius saved.');
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      setGeofenceMessage(message || (locale === 'ar' ? 'تعذر تحديد الموقع. اسمح للمتصفح بالوصول إلى الموقع وحاول مجددًا.' : 'Unable to get your location. Allow browser location access and retry.'));
    } finally {
      setGeofenceBusy(false);
    }
  };

  const addDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company || !deptName.trim()) return;
    await supabase.from('departments').insert({ company_id: company.id, name: deptName.trim() });
    setDeptName('');
    loadData();
  };

  const addShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company || !shiftForm.name.trim()) return;
    await supabase.from('shifts').insert({
      company_id: company.id,
      name: shiftForm.name.trim(),
      start_time: shiftForm.start_time,
      end_time: shiftForm.end_time,
      grace_minutes: Number(shiftForm.grace_minutes),
    });
    setShiftForm({ name: '', start_time: '09:00', end_time: '17:00', grace_minutes: 15 });
    loadData();
  };

  const addEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company || employeeInviteBusy) return;
    setEmployeeInviteBusy(true);
    setEmployeeInviteMessage('');
    try {
      const { data: employeeId, error: createError } = await supabase.rpc('create_employee_with_invitation', {
        p_employee_code: empForm.employee_code.trim() || null,
        p_full_name: empForm.full_name.trim(),
        p_job_title: empForm.job_title.trim(),
        p_email: empForm.email.trim().toLowerCase(),
        p_phone: empForm.phone.trim() || null,
        p_department_id: empForm.department_id || null,
        p_shift_id: empForm.shift_id || null,
      });
      if (createError) throw createError;
      if (!employeeId) throw new Error(locale === 'ar' ? 'لم يتم إنشاء الموظف.' : 'Employee could not be created.');

      setEmpForm({ employee_code: '', email: '', full_name: '', job_title: '', phone: '', department_id: '', shift_id: '' });
      await loadData();

      const { data: mailResult, error: mailError } = await supabase.functions.invoke('send-employee-invitation', {
        body: { employee_id: employeeId },
      });

      if (mailError || mailResult?.email_sent !== true) {
        const reason = mailResult?.reason || mailError?.message;
        setEmployeeInviteMessage(locale === 'ar'
          ? 'تم إنشاء الموظف والدعوة، لكن تعذّر إرسال البريد الإلكتروني.' + (reason ? ' السبب: ' + reason : '')
          : 'Employee and invitation were created, but email could not be sent.' + (reason ? ' Reason: ' + reason : ''));
      } else {
        setEmployeeInviteMessage(locale === 'ar'
          ? 'تم إنشاء الموظف وإرسال دعوة الحساب إلى بريده الإلكتروني.'
          : 'Employee created and account invitation email sent.');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      setEmployeeInviteMessage(locale === 'ar'
        ? 'تعذرت إضافة الموظف: ' + (message || 'حاول مرة أخرى.')
        : 'Employee could not be added: ' + (message || 'Please try again.'));
    } finally {
      setEmployeeInviteBusy(false);
    }
  };
  const filtered = employees.filter(
    (emp) =>
      emp.full_name.toLowerCase().includes(search.toLowerCase()) ||
      emp.employee_code.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {isHr && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Add Department */}
          <form onSubmit={addDepartment} className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
            <h3 className="font-semibold text-sm text-slate-800">
              {locale === 'ar' ? 'إضافة قسم' : 'Add Department'}
            </h3>
            <input
              type="text"
              required
              placeholder={locale === 'ar' ? 'اسم القسم' : 'Department name'}
              value={deptName}
              onChange={(e) => setDeptName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium"
            >
              <Plus className="w-4 h-4" /> {t.common.add}
            </button>
          </form>

          {/* Add Shift */}
          <form onSubmit={addShift} className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
            <h3 className="font-semibold text-sm text-slate-800">
              {locale === 'ar' ? 'إضافة وردية عمل' : 'Add Work Shift'}
            </h3>
            <input
              type="text"
              required
              placeholder={locale === 'ar' ? 'اسم الوردية' : 'Shift name'}
              value={shiftForm.name}
              onChange={(e) => setShiftForm({ ...shiftForm, name: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="time"
                required
                value={shiftForm.start_time}
                onChange={(e) => setShiftForm({ ...shiftForm, start_time: e.target.value })}
                className="px-2 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <input
                type="time"
                required
                value={shiftForm.end_time}
                onChange={(e) => setShiftForm({ ...shiftForm, end_time: e.target.value })}
                className="px-2 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <input
                type="number"
                min={0}
                max={180}
                value={shiftForm.grace_minutes}
                onChange={(e) => setShiftForm({ ...shiftForm, grace_minutes: Number(e.target.value) })}
                placeholder={locale === 'ar' ? 'سماح (د)' : 'Grace (m)'}
                className="px-2 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium"
            >
              <Plus className="w-4 h-4" /> {t.common.add}
            </button>
          </form>

          {/* Add Employee */}
          <form onSubmit={addEmployee} className="bg-white p-4 rounded-2xl border border-slate-200 space-y-2.5">
            <h3 className="font-semibold text-sm text-slate-800">
              {locale === 'ar' ? 'إضافة موظف' : 'Add Employee'}
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder={locale === 'ar' ? 'كود الموظف (تلقائي)' : 'Employee code (automatic)'}
                value={empForm.employee_code}
                onChange={(e) => setEmpForm({ ...empForm, employee_code: e.target.value })}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
              />
              <input
                type="text"
                required
                placeholder={locale === 'ar' ? 'الاسم الكامل' : 'Full Name'}
                value={empForm.full_name}
                onChange={(e) => setEmpForm({ ...empForm, full_name: e.target.value })}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <input
              type="email"
              required
              placeholder={locale === 'ar' ? 'البريد الإلكتروني للموظف' : 'Employee email'}
              value={empForm.email}
              onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder={locale === 'ar' ? 'المسمى الوظيفي (اختياري)' : 'Job Title (optional)'}
                value={empForm.job_title}
                onChange={(e) => setEmpForm({ ...empForm, job_title: e.target.value })}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
              />
              <input
                type="text"
                placeholder={locale === 'ar' ? 'الهاتف' : 'Phone'}
                value={empForm.phone}
                onChange={(e) => setEmpForm({ ...empForm, phone: e.target.value })}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={empForm.department_id}
                onChange={(e) => setEmpForm({ ...empForm, department_id: e.target.value })}
                className="px-2 py-1.5 rounded-lg border border-slate-300 text-sm"
              >
                <option value="">{locale === 'ar' ? 'القسم' : 'Department'}</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <select
                value={empForm.shift_id}
                onChange={(e) => setEmpForm({ ...empForm, shift_id: e.target.value })}
                className="px-2 py-1.5 rounded-lg border border-slate-300 text-sm"
              >
                <option value="">{locale === 'ar' ? 'الوردية' : 'Shift'}</option>
                {shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            {employeeInviteMessage && (
              <p className="text-xs text-indigo-700" role="status">{employeeInviteMessage}</p>
            )}
            <button
              type="submit"
              disabled={employeeInviteBusy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium disabled:opacity-50"
            >
              <Plus className="w-4 h-4" /> {employeeInviteBusy
                ? (locale === 'ar' ? 'جارٍ الإضافة وإرسال الدعوة...' : 'Adding and sending invitation...')
                : (locale === 'ar' ? 'إضافة وإرسال الدعوة' : 'Add & send invitation')}
            </button>          </form>

          {/* Cafe attendance geofence */}
          <section className="lg:col-span-3 bg-white p-4 rounded-2xl border border-indigo-100 space-y-3">
            <div>
              <h3 className="font-semibold text-sm text-slate-800">
                {locale === 'ar' ? 'نطاق الحضور والانصراف' : 'Attendance Geofence'}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {company?.geofence_latitude != null && company?.geofence_longitude != null
                  ? (locale === 'ar' ? 'تم تحديد موقع الكافيه. يمكن للموظفين التسجيل داخل النطاق فقط.' : 'Cafe location is set. Employees can clock in only inside this area.')
                  : (locale === 'ar' ? 'لم يتم تحديد موقع الكافيه بعد. قف داخل الكافيه واضغط حفظ الموقع.' : 'Cafe location is not set yet. Stand inside the cafe and save its location.')}
              </p>
            </div>
            <form onSubmit={saveGeofence} className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  {locale === 'ar' ? 'نصف قطر النطاق بالمتر' : 'Geofence radius (meters)'}
                </label>
                <input
                  type="number"
                  min={50}
                  max={2000}
                  step={10}
                  required
                  value={geofenceRadius}
                  onChange={(e) => setGeofenceRadius(Number(e.target.value))}
                  className="w-40 px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={geofenceBusy}
                className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium disabled:opacity-50"
              >
                {geofenceBusy
                  ? (locale === 'ar' ? 'جارٍ تحديد الموقع...' : 'Getting location...')
                  : (locale === 'ar' ? 'حفظ موقع الكافيه والنطاق الحالي' : 'Save cafe location and radius')}
              </button>
            </form>
            {geofenceMessage && (
              <p className="text-xs text-indigo-700" role="status">{geofenceMessage}</p>
            )}
          </section>
        </div>
      )}

      {/* Employee Directory */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-bold text-slate-800">
            {locale === 'ar' ? 'دليل الموظفين' : 'Employee Directory'}
          </h3>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.common.search}
            className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm w-full sm:w-64"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-start">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="p-3 text-start">{locale === 'ar' ? 'الكود' : 'Code'}</th>
                <th className="p-3 text-start">{locale === 'ar' ? 'الاسم' : 'Name'}</th>
                <th className="p-3 text-start">{locale === 'ar' ? 'الوظيفة' : 'Job Title'}</th>
                <th className="p-3 text-start">{locale === 'ar' ? 'القسم' : 'Department'}</th>
                <th className="p-3 text-start">{locale === 'ar' ? 'الوردية' : 'Shift'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-400">
                    {t.common.noData}
                  </td>
                </tr>
              ) : (
                filtered.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50">
                    <td className="p-3 font-mono text-xs">{emp.employee_code}</td>
                    <td className="p-3 font-medium text-slate-900">{emp.full_name}</td>
                    <td className="p-3 text-slate-600">{emp.job_title}</td>
                    <td className="p-3 text-slate-600">
                      {departments.find((d) => d.id === emp.department_id)?.name || '—'}
                    </td>
                    <td className="p-3 text-slate-600">
                      {shifts.find((s) => s.id === emp.shift_id)?.name || '—'}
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
