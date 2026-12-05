ALTER TABLE public.payslip_release_schedules
  ADD COLUMN notification_title text,
  ADD COLUMN notification_body text;

CREATE FUNCTION app_private.queue_payslip_notice(
  target_employee text, target_month date, message_title text, message_body text
)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  notice_id uuid;
BEGIN
  IF nullif(trim(target_employee), '') IS NULL THEN RETURN 0; END IF;
  INSERT INTO app_private.payslip_notice_delivery(employee_id,payroll_month)
    VALUES (target_employee,target_month) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN 0; END IF;

  SELECT id INTO notice_id FROM public.app_notifications
    WHERE audience='employee' AND notification_type='payslip'
      AND employee_id=target_employee AND title=message_title AND body=message_body
    ORDER BY created_at DESC LIMIT 1;
  IF notice_id IS NULL THEN
    INSERT INTO public.app_notifications(title,body,notification_type,audience,employee_id)
      VALUES (message_title,message_body,'payslip','employee',target_employee)
      RETURNING id INTO notice_id;
  END IF;
  UPDATE app_private.payslip_notice_delivery SET notification_id=notice_id
    WHERE employee_id=target_employee AND payroll_month=target_month;
  RETURN 1;
END;
$$;
REVOKE ALL ON FUNCTION app_private.queue_payslip_notice(text,date,text,text)
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION app_private.payslip_published_notice()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  target_month date;
  message_title text;
  message_body text;
BEGIN
  IF NEW.is_published IS DISTINCT FROM true
     OR (NEW.release_at IS NOT NULL AND NEW.release_at > now()) THEN
    RETURN NEW;
  END IF;
  target_month := date_trunc('month', NEW.period::timestamp)::date;
  SELECT s.notification_title, s.notification_body INTO message_title, message_body
  FROM public.payslip_release_schedules s
  WHERE s.payroll_month = target_month AND s.released_at IS NULL
    AND s.release_at = NEW.release_at AND NEW.id::text = ANY(s.payroll_ids)
  ORDER BY s.updated_at DESC LIMIT 1;
  PERFORM app_private.queue_payslip_notice(
    trim(NEW.employee_id), target_month,
    coalesce(message_title, 'New Payslip Available'),
    coalesce(message_body, format('Your %s payslip is ready to view.',
      to_char(target_month, 'FMMonth YYYY')))
  );
  RETURN NEW;
END;
$$;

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
  recipient text;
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

    for recipient in
      select distinct trim(p.employee_id::text)
      from public.payroll p
      where date_trunc('month', p.period::timestamp)::date = schedule_row.payroll_month
        and p.is_published and p.release_at <= now()
        and (schedule_row.payroll_ids is null or (
          p.id::text = any(schedule_row.payroll_ids)
          and p.release_at = schedule_row.release_at
        ))
    loop
      inserted_count := inserted_count + app_private.queue_payslip_notice(
        recipient, schedule_row.payroll_month,
        coalesce(schedule_row.notification_title, 'New Payslip Available'),
        coalesce(schedule_row.notification_body, format('Your %s payslip is ready to view.',
          to_char(schedule_row.payroll_month, 'FMMonth YYYY')))
      );
    end loop;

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

drop function if exists public.schedule_monthly_payslip_release(date, timestamptz, jsonb, text);
create or replace function public.schedule_monthly_payslip_release(
  p_payroll_month date,
  p_release_at timestamptz,
  p_increment_employees jsonb default '[]'::jsonb,
  p_branch_id text default null,
  p_notification_title text default null,
  p_notification_body text default null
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
  message_title text := nullif(btrim(p_notification_title), '');
  message_body text := nullif(btrim(p_notification_body), '');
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

  if char_length(message_title) > 80 or char_length(message_body) > 240 then
    raise exception 'Notification title and message must fit 80 and 240 characters';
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
    notification_title,
    notification_body,
    scheduled_by,
    released_at
  ) values (
    target_month,
    target_branch,
    target_ids,
    p_release_at,
    p_increment_employees,
    message_title,
    message_body,
    actor,
    null
  )
  on conflict (payroll_month, branch_scope) do update
  set
    release_at = excluded.release_at,
    payroll_ids = excluded.payroll_ids,
    increment_employees = excluded.increment_employees,
    notification_title = excluded.notification_title,
    notification_body = excluded.notification_body,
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

comment on function public.schedule_monthly_payslip_release(date, timestamptz, jsonb, text, text, text) is
  'Admin RPC that schedules pending payslips and increment notifications by payroll month and optional branch.';

revoke all on function public.schedule_monthly_payslip_release(date, timestamptz, jsonb, text, text, text)
  from public, anon;
grant execute on function public.schedule_monthly_payslip_release(date, timestamptz, jsonb, text, text, text)
  to authenticated;
