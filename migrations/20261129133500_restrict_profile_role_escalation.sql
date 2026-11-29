-- Protect profile roles from self-escalation and keep notification updates
-- inside the authenticated user's own company.
drop policy if exists profiles_update_self_or_hr on public.profiles;
create policy profiles_update_self_or_hr
on public.profiles
for update
to authenticated
using (
  (
    id = (select auth.uid())
    and company_id = (select public.current_company_id())
  )
  or (
    company_id = (select public.current_company_id())
    and (select public.current_app_role()) = 'hr'::public.app_role
    and id <> (select auth.uid())
  )
)
with check (
  company_id = (select public.current_company_id())
  and (
    (
      id = (select auth.uid())
      and role = (select public.current_app_role())
    )
    or (
      (select public.current_app_role()) = 'hr'::public.app_role
      and id <> (select auth.uid())
      and role = any (array[
        'employee'::public.app_role,
        'manager'::public.app_role,
        'accountant'::public.app_role
      ])
    )
  )
);

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own
on public.notifications
for update
to authenticated
using (
  company_id = (select public.current_company_id())
  and recipient_profile_id = (select auth.uid())
)
with check (
  company_id = (select public.current_company_id())
  and recipient_profile_id = (select auth.uid())
);
