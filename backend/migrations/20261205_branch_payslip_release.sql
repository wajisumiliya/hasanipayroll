create table if not exists public.payslip_release_schedules (
  id uuid primary key default gen_random_uuid(),
  payroll_month date not null unique,
  release_at timestamptz not null,
  increment_employees jsonb not null default '[]'::jsonb,
  scheduled_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  released_at timestamptz,
  constraint payslip_release_increment_employees_array
    check (jsonb_typeof(increment_employees) = 'array')
);

alter table public.payslip_release_schedules enable row level security;
revoke all on public.payslip_release_schedules from anon, authenticated;

alter table public.payslip_release_schedules
  add column if not exists branch_scope text not null default '',
  add column if not exists payroll_ids text[];

alter table public.payslip_release_schedules
  drop constraint if exists payslip_release_schedules_payroll_month_key;
create unique index if not exists payslip_release_month_branch_idx
  on public.payslip_release_schedules (payroll_month, branch_scope);

-- Preserve the recipients of schedules saved before branch scheduling.
update public.payslip_release_schedules s
set payroll_ids = array(
  select p.id::text from public.payroll p
  where date_trunc('month', p.period::timestamp)::date = s.payroll_month
    and p.is_published and p.release_at = s.release_at
)
where s.released_at is null and s.payroll_ids is null;

create or replace function public.release_due_payslips(
  p_schedule_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  schedule_row public.payslip_release_schedules%rowtype;
  payslip_body text;
  increment_body text;
  inserted_count integer := 0;
  affected_count integer := 0;
begin
  perform pg_advisory_xact_lock(hashtext('hasani-payslip-release'));
  for schedule_row in
    select s.*
    from public.payslip_release_schedules s
    where s.released_at is null
      and s.release_at <= now()
      and (p_schedule_id is null or s.id = p_schedule_id)
    order by s.release_at
    for update skip locked
  loop
    update public.payroll p
    set
      is_published = true,
      release_at = schedule_row.release_at,
      published_at = coalesce(p.published_at, now()),
      published_by = coalesce(p.published_by, schedule_row.scheduled_by),
      updated_at = now()
    where date_trunc('month', p.period::timestamp)::date =
      schedule_row.payroll_month
      and schedule_row.payroll_ids is null;

    payslip_body := format(
      'Your %s payslip is ready to view.',
      to_char(schedule_row.payroll_month, 'FMMonth YYYY')
    );

    insert into public.app_notifications (
      title,
      body,
      notification_type,
      audience,
      branch_id,
      employee_id
    )
    select distinct
      'New Payslip Available',
      payslip_body,
      'payslip',
      'employee',
      null,
      trim(p.employee_id::text)
    from public.payroll p
    where date_trunc('month', p.period::timestamp)::date =
        schedule_row.payroll_month
      and p.is_published = true
      and p.release_at <= now()
      and (schedule_row.payroll_ids is null or (
        p.id::text = any(schedule_row.payroll_ids)
        and p.release_at = schedule_row.release_at
      ))
      and nullif(trim(p.employee_id::text), '') is not null
      and not exists (
        select 1
        from public.app_notifications n
        where n.audience = 'employee'
          and n.notification_type = 'payslip'
          and n.employee_id = trim(p.employee_id::text)
          and n.body = payslip_body
      );

    get diagnostics affected_count = row_count;
    inserted_count := inserted_count + affected_count;

    insert into public.app_notifications (
      title,
      body,
      notification_type,
      audience,
      branch_id,
      employee_id
    )
    select distinct
      'Salary Increment Confirmed',
      format(
        'Your RM %s salary increment is reflected in your %s payslip.',
        to_char(increment.increment_amount, 'FM999999990.00'),
        to_char(schedule_row.payroll_month, 'FMMonth YYYY')
      ),
      'increment',
      'employee',
      null,
      trim(increment.employee_id)
    from jsonb_to_recordset(schedule_row.increment_employees) as increment(
      employee_id text,
      increment_amount numeric
    )
    where nullif(trim(increment.employee_id), '') is not null
      and increment.increment_amount between 50 and 1000
      and mod(increment.increment_amount, 50) = 0
      and exists (
        select 1
        from public.payroll p
        where date_trunc('month', p.period::timestamp)::date =
            schedule_row.payroll_month
          and trim(p.employee_id::text) = trim(increment.employee_id)
          and p.is_published = true
          and p.release_at <= now()
          and (schedule_row.payroll_ids is null or (
            p.id::text = any(schedule_row.payroll_ids)
            and p.release_at = schedule_row.release_at
          ))
      )
      and not exists (
        select 1
        from public.app_notifications n
        where n.audience = 'employee'
          and n.notification_type = 'increment'
          and n.employee_id = trim(increment.employee_id)
          and n.body = format(
            'Your RM %s salary increment is reflected in your %s payslip.',
            to_char(increment.increment_amount, 'FM999999990.00'),
            to_char(schedule_row.payroll_month, 'FMMonth YYYY')
          )
      );

    get diagnostics affected_count = row_count;
    inserted_count := inserted_count + affected_count;

    update public.payslip_release_schedules
    set released_at = now(), updated_at = now()
    where id = schedule_row.id;
  end loop;

  return inserted_count;
end;
$$;

comment on function public.release_due_payslips(uuid) is
  'Atomically releases scheduled payslips and creates payslip plus increment notifications.';

revoke all on function public.release_due_payslips(uuid)
  from public, anon, authenticated;
grant execute on function public.release_due_payslips(uuid) to service_role;

drop function if exists public.schedule_monthly_payslip_release(date, timestamptz, jsonb);
create or replace function public.schedule_monthly_payslip_release(
  p_payroll_month date,
  p_release_at timestamptz,
  p_increment_employees jsonb default '[]'::jsonb,
  p_branch_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  target_month date := date_trunc('month', p_payroll_month)::date;
  schedule_id uuid;
  target_branch text := upper(trim(coalesce(p_branch_id, '')));
  target_ids text[];
  payroll_count integer := 0;
  increment_count integer := 0;
  actor text := coalesce(
    nullif(auth.jwt() ->> 'email', ''),
    nullif(auth.jwt() ->> 'sub', ''),
    'admin'
  );
begin
  if coalesce(public.current_app_role(), '') <> 'admin' then
    raise exception 'Administrator access required';
  end if;
  if target_month is null then
    raise exception 'A payroll month is required';
  end if;
  if p_release_at is null then
    raise exception 'A payslip release time is required';
  end if;
  if p_release_at < now() - interval '1 minute' then
    raise exception 'Payslip release time cannot be in the past';
  end if;
  if p_increment_employees is null
      or jsonb_typeof(p_increment_employees) <> 'array' then
    raise exception 'Increment employees must be a JSON array';
  end if;

  perform pg_advisory_xact_lock(hashtext('hasani-payslip-release'));

  select array_agg(p.id::text)
  into target_ids
  from public.payroll p
  where date_trunc('month', p.period::timestamp)::date = target_month
    and (p.is_published is distinct from true or p.release_at > now())
    and (target_branch = '' or exists (
      select 1 from public.employees e
      where upper(trim(e.employee_id::text)) = upper(trim(p.employee_id::text))
        and upper(coalesce(nullif(trim(e.payroll_branch_id::text), ''),
                           trim(e.branch_id::text))) = target_branch
    ));

  payroll_count := coalesce(cardinality(target_ids), 0);
  if payroll_count = 0 then
    raise exception 'No unpublished or scheduled payslips match this selection for %',
      to_char(target_month, 'FMMonth YYYY');
  end if;

  select count(*)::integer
  into increment_count
  from jsonb_to_recordset(p_increment_employees) as increment(
    employee_id text,
    increment_amount numeric
  )
  where nullif(trim(increment.employee_id), '') is not null
    and increment.increment_amount between 50 and 1000
    and mod(increment.increment_amount, 50) = 0
    and exists (
      select 1 from public.payroll p
      where p.id::text = any(target_ids)
        and trim(p.employee_id::text) = trim(increment.employee_id)
    );

  -- A later scheduling action owns the overlapping payroll rows.
  update public.payslip_release_schedules s
  set payroll_ids = array(
    select recipient.id from unnest(s.payroll_ids) as recipient(id)
    where not (recipient.id = any(target_ids))
  ),
  updated_at = now()
  where s.payroll_month = target_month and s.released_at is null
    and s.payroll_ids && target_ids;

  insert into public.payslip_release_schedules (
    payroll_month,
    branch_scope,
    payroll_ids,
    release_at,
    increment_employees,
    scheduled_by,
    released_at
  ) values (
    target_month,
    target_branch,
    target_ids,
    p_release_at,
    p_increment_employees,
    actor,
    null
  )
  on conflict (payroll_month, branch_scope) do update
  set
    release_at = excluded.release_at,
    payroll_ids = excluded.payroll_ids,
    increment_employees = excluded.increment_employees,
    scheduled_by = excluded.scheduled_by,
    released_at = null,
    updated_at = now()
  returning id into schedule_id;

  update public.payroll p
  set
    is_published = true,
    release_at = p_release_at,
    published_at = coalesce(p.published_at, now()),
    published_by = actor,
    updated_at = now()
  where p.id::text = any(target_ids);

  if p_release_at <= now() then
    perform public.release_due_payslips(schedule_id);
  end if;

  return jsonb_build_object(
    'schedule_id', schedule_id,
    'payroll_count', payroll_count,
    'increment_count', increment_count,
    'release_at', p_release_at,
    'released', p_release_at <= now()
  );
end;
$$;

comment on function public.schedule_monthly_payslip_release(date, timestamptz, jsonb, text) is
  'Admin RPC that schedules pending payslips and increment notifications by payroll month and optional branch.';

revoke all on function public.schedule_monthly_payslip_release(date, timestamptz, jsonb, text)
  from public, anon;
grant execute on function public.schedule_monthly_payslip_release(date, timestamptz, jsonb, text)
  to authenticated;
