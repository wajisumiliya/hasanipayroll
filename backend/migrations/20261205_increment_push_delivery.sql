ALTER TABLE app_private.payslip_notice_delivery
  ADD COLUMN notice_kind text NOT NULL DEFAULT 'payslip'
    CHECK (notice_kind IN ('payslip', 'increment')),
  DROP CONSTRAINT payslip_notice_delivery_pkey,
  ADD PRIMARY KEY (employee_id, payroll_month, notice_kind);

CREATE OR REPLACE FUNCTION app_private.queue_payslip_notice(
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
    WHERE employee_id=target_employee AND payroll_month=target_month
      AND notice_kind='payslip';
  RETURN 1;
END;
$$;
REVOKE ALL ON FUNCTION app_private.queue_payslip_notice(text,date,text,text)
  FROM PUBLIC, anon, authenticated;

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

    with new_notices as (
      insert into public.app_notifications (
        title,
        body,
        notification_type,
        audience,
        branch_id,
        employee_id
      )
      select distinct
        message.title,
        message.body,
        'increment',
        'employee',
        null,
        trim(increment.employee_id)
      from jsonb_to_recordset(schedule_row.increment_employees) as increment(
        employee_id text,
        increment_amount numeric,
        notification_title text,
        notification_message text
      )
      cross join lateral (
        select
          coalesce(nullif(left(btrim(increment.notification_title), 80), ''),
                   'Salary Increment Confirmed') as title,
          replace(replace(
            coalesce(nullif(left(btrim(increment.notification_message), 240), ''),
                     'Your RM {amount} salary increment is reflected in your {month} payslip.'),
            '{amount}', to_char(increment.increment_amount, 'FM999999990.00')),
            '{month}', to_char(schedule_row.payroll_month, 'FMMonth YYYY')) as body
      ) as message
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
            and n.title = message.title
            and n.body = message.body
        )
      returning id, employee_id
    )
    insert into app_private.payslip_notice_delivery (
      employee_id, payroll_month, notification_id, notice_kind
    )
    select employee_id, schedule_row.payroll_month, id, 'increment'
    from new_notices
    on conflict do nothing;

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
