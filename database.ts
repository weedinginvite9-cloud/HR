export type AppRole = 'employee' | 'hr' | 'manager' | 'accountant';
export type AttendanceStatus = 'present' | 'late' | 'absent' | 'missing_punch' | 'leave';
export type RequestStatus = 'pending' | 'approved' | 'rejected';
export type AdjustmentType = 'bonus' | 'penalty' | 'deduction';
export type PayrollStatus = 'draft' | 'approved' | 'paid';

export interface Company {
  id: string;
  name: string;
  code: string;
  created_at: string;
  timezone?: string;
  hr_notification_email?: string | null;
  geofence_latitude?: number | null;
  geofence_longitude?: number | null;
  geofence_radius_m?: number;
  geofence_enabled?: boolean;
}

export interface Profile {
  id: string;
  company_id: string;
  role: AppRole;
  full_name: string;
  email: string;
  locale: 'ar' | 'en';
  created_at: string;
}

export interface Department {
  id: string;
  company_id: string;
  name: string;
  manager_profile_id: string | null;
  created_at: string;
}

export interface Shift {
  id: string;
  company_id: string;
  name: string;
  start_time: string;
  end_time: string;
  grace_minutes: number;
  created_at: string;
}

export interface Employee {
  id: string;
  company_id: string;
  profile_id: string | null;
  department_id: string | null;
  shift_id: string | null;
  employee_code: string;
  full_name: string;
  job_title: string;
  phone: string | null;
  hire_date: string;
  is_active: boolean;
  created_at: string;
}

export interface EmployeeCompensation {
  id: string;
  company_id: string;
  employee_id: string;
  base_salary: number;
  currency: string;
  effective_date: string;
  updated_at: string;
}

export interface AttendanceLog {
  id: string;
  company_id: string;
  employee_id: string;
  work_date: string;
  check_in: string | null;
  check_out: string | null;
  status: AttendanceStatus;
  late_minutes: number;
  notes: string | null;
  created_at: string;
}

export interface LeaveRequest {
  id: string;
  company_id: string;
  employee_id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  days_count: number;
  reason: string | null;
  status: RequestStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  medical_certificate_path?: string | null;
}

export interface PayrollAdjustment {
  id: string;
  company_id: string;
  employee_id: string;
  adjustment_type: AdjustmentType;
  amount: number;
  reason: string;
  effective_date: string;
  created_by: string | null;
  created_at: string;
}

export interface PayrollRun {
  id: string;
  company_id: string;
  period_year: number;
  period_month: number;
  status: PayrollStatus;
  created_by: string | null;
  created_at: string;
}

export interface PayrollItem {
  id: string;
  company_id: string;
  payroll_run_id: string;
  employee_id: string;
  base_salary: number;
  total_bonuses: number;
  total_penalties: number;
  total_deductions: number;
  net_salary: number;
  notes: string | null;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  company_id: string;
  recipient_profile_id: string;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}
