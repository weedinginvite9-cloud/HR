-- Split write permissions from SELECT policies to avoid overlapping permissive policies.
do $$
declare
  item record;
begin
  for item in
    select * from (values
      ('departments','departments_manage_hr','(company_id = public.current_company_id() AND public.current_app_role() = ''hr''::public.app_role)'),
      ('employees','employees_manage_hr','(company_id = public.current_company_id() AND public.current_app_role() = ''hr''::public.app_role)'),
      ('shifts','shifts_manage_hr','(company_id = public.current_company_id() AND public.current_app_role() = ''hr''::public.app_role)'),
      ('employee_compensation','compensation_manage_hr_accountant','(company_id = public.current_company_id() AND public.current_app_role() = ANY (ARRAY[''hr''::public.app_role, ''accountant''::public.app_role]))'),
      ('payroll_adjustments','adjustments_manage_hr_accountant','(company_id = public.current_company_id() AND public.current_app_role() = ANY (ARRAY[''hr''::public.app_role, ''accountant''::public.app_role]))'),
      ('payroll_items','payroll_items_manage_hr_accountant','(company_id = public.current_company_id() AND public.current_app_role() = ANY (ARRAY[''hr''::public.app_role, ''accountant''::public.app_role]))'),
      ('payroll_runs','payroll_runs_manage_hr_accountant','(company_id = public.current_company_id() AND public.current_app_role() = ANY (ARRAY[''hr''::public.app_role, ''accountant''::public.app_role]))')
    ) as v(table_name, policy_prefix, role_check)
  loop
    execute format('drop policy if exists %I on public.%I', item.policy_prefix, item.table_name);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (%s)',
      item.policy_prefix || '_insert', item.table_name, item.role_check
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (%s) with check (%s)',
      item.policy_prefix || '_update', item.table_name, item.role_check, item.role_check
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using (%s)',
      item.policy_prefix || '_delete', item.table_name, item.role_check
    );
  end loop;
end $$;

-- Keep employee department and shift references inside the same company.
create or replace function public.ensure_employee_relation_same_company()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.department_id is not null and not exists (
    select 1 from public.departments d
    where d.id = new.department_id and d.company_id = new.company_id
  ) then
    raise exception 'DEPARTMENT_COMPANY_MISMATCH' using errcode = '23514';
  end if;

  if new.shift_id is not null and not exists (
    select 1 from public.shifts s
    where s.id = new.shift_id and s.company_id = new.company_id
  ) then
    raise exception 'SHIFT_COMPANY_MISMATCH' using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.ensure_employee_relation_same_company() from public, anon, authenticated;

drop trigger if exists employees_same_company_relations on public.employees;
create trigger employees_same_company_relations
before insert or update of company_id, department_id, shift_id
on public.employees
for each row execute function public.ensure_employee_relation_same_company();
