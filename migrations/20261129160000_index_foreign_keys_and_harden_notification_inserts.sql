-- Supporting indexes for frequent joins and parent-row maintenance.
create index if not exists idx_company_invitations_invited_by on public.company_invitations(invited_by);
create index if not exists idx_departments_manager_profile on public.departments(manager_profile_id);
create index if not exists idx_employee_compensation_company on public.employee_compensation(company_id);
create index if not exists idx_employees_shift on public.employees(shift_id);
create index if not exists idx_leave_requests_employee on public.leave_requests(employee_id);
create index if not exists idx_leave_requests_reviewed_by on public.leave_requests(reviewed_by);
create index if not exists idx_notifications_company on public.notifications(company_id);
create index if not exists idx_payroll_adjustments_created_by on public.payroll_adjustments(created_by);
create index if not exists idx_payroll_adjustments_employee on public.payroll_adjustments(employee_id);
create index if not exists idx_payroll_items_company on public.payroll_items(company_id);
create index if not exists idx_payroll_items_employee on public.payroll_items(employee_id);
create index if not exists idx_payroll_runs_created_by on public.payroll_runs(created_by);

drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own
on public.notifications
for select
to authenticated
using (
  company_id = (select public.current_company_id())
  and recipient_profile_id = (select auth.uid())
);

drop policy if exists notifications_insert_company on public.notifications;
