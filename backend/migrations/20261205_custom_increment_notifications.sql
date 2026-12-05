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
