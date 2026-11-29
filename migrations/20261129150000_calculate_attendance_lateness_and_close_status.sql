create or replace function public.employee_check_in(
  p_latitude double precision,
  p_longitude double precision,
  p_accuracy_m double precision
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_uid uuid := auth.uid();
  v_employee_id uuid;
  v_company_id uuid;
  v_timezone text;
  v_center_lat double precision;
  v_center_lon double precision;
  v_radius_m integer;
  v_geofence_enabled boolean;
  v_shift_start time;
  v_grace_minutes integer := 0;
  v_now timestamptz := now();
  v_work_date date;
  v_scheduled_start timestamptz;
  v_late_minutes integer := 0;
  v_log_id uuid;
  v_a double precision;
  v_distance_m double precision;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_latitude is null or p_longitude is null
     or p_latitude not between -90 and 90
     or p_longitude not between -180 and 180 then
    raise exception 'INVALID_LOCATION';
  end if;
  if p_accuracy_m is null or p_accuracy_m < 0 or p_accuracy_m > 150 then
    raise exception 'LOCATION_ACCURACY_TOO_LOW';
  end if;

  select e.id, e.company_id, c.timezone, c.geofence_latitude,
         c.geofence_longitude, c.geofence_radius_m, c.geofence_enabled,
         s.start_time, coalesce(s.grace_minutes, 0)
    into v_employee_id, v_company_id, v_timezone, v_center_lat,
         v_center_lon, v_radius_m, v_geofence_enabled,
         v_shift_start, v_grace_minutes
  from public.employees e
  join public.companies c on c.id = e.company_id
  left join public.shifts s on s.id = e.shift_id and s.company_id = e.company_id
  where e.profile_id = v_uid and e.is_active = true
  limit 1;

  if v_employee_id is null then raise exception 'ACTIVE_EMPLOYEE_NOT_FOUND'; end if;
  if not coalesce(v_geofence_enabled, false) then raise exception 'GEOFENCE_DISABLED'; end if;
  if v_center_lat is null or v_center_lon is null then raise exception 'GEOFENCE_NOT_CONFIGURED'; end if;
  if not exists (
    select 1 from pg_timezone_names
    where name = coalesce(nullif(trim(v_timezone), ''), 'Africa/Cairo')
  ) then raise exception 'INVALID_COMPANY_TIMEZONE'; end if;

  v_a := power(sin(radians(p_latitude - v_center_lat) / 2), 2)
       + cos(radians(v_center_lat)) * cos(radians(p_latitude))
       * power(sin(radians(p_longitude - v_center_lon) / 2), 2);
  v_a := least(1, greatest(0, v_a));
  v_distance_m := 6371000 * 2 * atan2(sqrt(v_a), sqrt(1 - v_a));
  if v_distance_m > v_radius_m then raise exception 'OUTSIDE_GEOFENCE'; end if;

  v_timezone := coalesce(nullif(trim(v_timezone), ''), 'Africa/Cairo');
  v_work_date := (v_now at time zone v_timezone)::date;
  if v_shift_start is not null then
    v_scheduled_start := (v_work_date + v_shift_start + make_interval(mins => v_grace_minutes)) at time zone v_timezone;
    v_late_minutes := greatest(0, floor(extract(epoch from (v_now - v_scheduled_start)) / 60)::integer);
  end if;

  insert into public.attendance_logs(company_id, employee_id, work_date, check_in, status, late_minutes)
  values (v_company_id, v_employee_id, v_work_date, v_now, 'missing_punch', v_late_minutes)
  on conflict (employee_id, work_date) do nothing
  returning id into v_log_id;

  if v_log_id is null then raise exception 'ATTENDANCE_ALREADY_RECORDED'; end if;
  return v_log_id;
end;
$function$;

create or replace function public.employee_check_out(
  p_latitude double precision,
  p_longitude double precision,
  p_accuracy_m double precision
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_uid uuid := auth.uid();
  v_employee_id uuid;
  v_company_id uuid;
  v_center_lat double precision;
  v_center_lon double precision;
  v_radius_m integer;
  v_geofence_enabled boolean;
  v_a double precision;
  v_distance_m double precision;
  v_target_id uuid;
  v_now timestamptz := now();
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_latitude is null or p_longitude is null
     or p_latitude not between -90 and 90
     or p_longitude not between -180 and 180 then
    raise exception 'INVALID_LOCATION';
  end if;
  if p_accuracy_m is null or p_accuracy_m < 0 or p_accuracy_m > 150 then
    raise exception 'LOCATION_ACCURACY_TOO_LOW';
  end if;

  select e.id, e.company_id, c.geofence_latitude, c.geofence_longitude,
         c.geofence_radius_m, c.geofence_enabled
    into v_employee_id, v_company_id, v_center_lat, v_center_lon,
         v_radius_m, v_geofence_enabled
  from public.employees e
  join public.companies c on c.id = e.company_id
  where e.profile_id = v_uid and e.is_active = true
  limit 1;

  if v_employee_id is null then raise exception 'ACTIVE_EMPLOYEE_NOT_FOUND'; end if;
  if not coalesce(v_geofence_enabled, false) then raise exception 'GEOFENCE_DISABLED'; end if;
  if v_center_lat is null or v_center_lon is null then raise exception 'GEOFENCE_NOT_CONFIGURED'; end if;

  v_a := power(sin(radians(p_latitude - v_center_lat) / 2), 2)
       + cos(radians(v_center_lat)) * cos(radians(p_latitude))
       * power(sin(radians(p_longitude - v_center_lon) / 2), 2);
  v_a := least(1, greatest(0, v_a));
  v_distance_m := 6371000 * 2 * atan2(sqrt(v_a), sqrt(1 - v_a));
  if v_distance_m > v_radius_m then
    raise exception 'OUTSIDE_GEOFENCE: distance %.0f m; allowed % m', v_distance_m, v_radius_m;
  end if;

  with target as (
    select a.id
    from public.attendance_logs a
    where a.company_id = v_company_id
      and a.employee_id = v_employee_id
      and a.check_in is not null
      and a.check_out is null
    order by a.work_date desc, a.check_in desc
    limit 1
    for update
  )
  update public.attendance_logs a
  set check_out = v_now,
      status = case when a.late_minutes > 0 then 'late'::public.attendance_status else 'present'::public.attendance_status end
  from target
  where a.id = target.id
    and a.company_id = v_company_id
    and a.employee_id = v_employee_id
    and a.check_out is null
  returning a.id into v_target_id;

  if v_target_id is null then raise exception 'NO_OPEN_CHECK_IN_FOUND'; end if;
  return v_target_id;
end;
$function$;

revoke all on function public.employee_check_in(double precision, double precision, double precision) from public, anon;
revoke all on function public.employee_check_out(double precision, double precision, double precision) from public, anon;
grant execute on function public.employee_check_in(double precision, double precision, double precision) to authenticated;
grant execute on function public.employee_check_out(double precision, double precision, double precision) to authenticated;
