create or replace function public.claim_company_onboarding()
returns boolean
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $function$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_confirmed_at timestamptz;
  v_metadata jsonb;
  v_company_id uuid;
  v_company_name text;
  v_company_code text;
  v_full_name text;
  v_locale text;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 0));

  select email, email_confirmed_at, raw_user_meta_data
    into v_email, v_confirmed_at, v_metadata
  from auth.users
  where id = v_uid;

  if v_metadata ->> 'signup_mode' is distinct from 'company' then
    return false;
  end if;

  if exists (select 1 from public.profiles where id = v_uid) then
    return true;
  end if;

  if v_confirmed_at is null then
    return false;
  end if;

  v_company_name := trim(coalesce(v_metadata ->> 'company_name', ''));
  v_company_code := upper(trim(coalesce(v_metadata ->> 'company_code', '')));
  v_full_name := trim(coalesce(v_metadata ->> 'full_name', ''));
  v_locale := case when v_metadata ->> 'locale' = 'en' then 'en' else 'ar' end;

  if length(v_company_name) < 2 or length(v_company_code) < 2 or length(v_full_name) < 2 or coalesce(trim(v_email), '') = '' then
    raise exception 'COMPANY_SIGNUP_DETAILS_INCOMPLETE';
  end if;

  begin
    insert into public.companies(name, code)
    values (v_company_name, v_company_code)
    returning id into v_company_id;
  exception when unique_violation then
    raise exception 'COMPANY_CODE_ALREADY_EXISTS';
  end;

  insert into public.profiles(id, company_id, role, full_name, email, locale)
  values (v_uid, v_company_id, 'hr', v_full_name, lower(v_email), v_locale);

  return true;
end;
$function$;

revoke all on function public.claim_company_onboarding() from public, anon;
grant execute on function public.claim_company_onboarding() to authenticated;
