CREATE OR REPLACE FUNCTION app_private.sync_payroll_increment(target_employee text,target_period date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  month_date date=date_trunc('month',target_period)::date;
  current_details text; join_date date; configured_attendance numeric; state_row app_private.payroll_increment_state%ROWTYPE;
  current_pay record; previous_pay record; row_count integer; amount numeric(14,2); label text;
BEGIN
  -- Salary-default row locks serialize all increment metadata writes for an employee.
  SELECT d.inc_details,e.joining_date,d.elaun_kedatangan INTO current_details,join_date,configured_attendance
    FROM public.employee_salary_defaults d JOIN public.employees e ON e.employee_id=d.employee_id
    WHERE d.employee_id=target_employee FOR UPDATE OF d;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT count(*) INTO row_count FROM public.payroll
    WHERE employee_id=target_employee AND period>=month_date AND period<month_date+INTERVAL '1 month';
  IF row_count=0 THEN
    SELECT * INTO state_row FROM app_private.payroll_increment_state WHERE employee_id=target_employee AND period=month_date;
    IF FOUND AND state_row.applied_inc_details IS NOT NULL AND current_details IS NOT DISTINCT FROM state_row.applied_inc_details THEN
      UPDATE public.employee_salary_defaults SET inc_details=state_row.inc_details_before WHERE employee_id=target_employee;
    END IF;
    UPDATE app_private.payroll_increment_state SET detected_amount=NULL,applied_inc_details=NULL,updated_at=clock_timestamp()
      WHERE employee_id=target_employee AND period=month_date;
    RETURN;
  END IF;
  IF row_count<>1 THEN RETURN; END IF;
  INSERT INTO app_private.payroll_increment_state(employee_id,period,inc_details_before,joining_date_before)
    VALUES(target_employee,month_date,current_details,join_date) ON CONFLICT(employee_id,period) DO NOTHING;
  SELECT * INTO state_row FROM app_private.payroll_increment_state WHERE employee_id=target_employee AND period=month_date;
  SELECT coalesce(basic_salary,0)::numeric AS basic,coalesce((to_jsonb(p)->>'attendance_allowance_default')::numeric,elaun_kedatangan,0) AS attendance,
    coalesce(elaun_perkhidmatan,0)::numeric AS service,coalesce(elaun_kerajinan,0)::numeric AS diligence
    INTO current_pay FROM public.payroll p WHERE employee_id=target_employee AND period>=month_date AND period<month_date+INTERVAL '1 month';
  IF current_pay.basic<0 OR current_pay.attendance<0 OR current_pay.service<0 OR current_pay.diligence<0
    OR current_pay.basic::text IN ('NaN','Infinity','-Infinity') OR current_pay.attendance::text IN ('NaN','Infinity','-Infinity')
    OR current_pay.service::text IN ('NaN','Infinity','-Infinity') OR current_pay.diligence::text IN ('NaN','Infinity','-Infinity') THEN RETURN; END IF;
  SELECT max(coalesce(basic_salary,0))::numeric AS basic,max(coalesce((to_jsonb(p)->>'attendance_allowance_default')::numeric,elaun_kedatangan,0)) AS attendance,
    max(coalesce(elaun_perkhidmatan,0))::numeric AS service,max(coalesce(elaun_kerajinan,0))::numeric AS diligence,count(*) AS count, bool_or(to_jsonb(p)->>'attendance_allowance_default' IS NOT NULL) AS has_attendance_snapshot
    INTO previous_pay FROM public.payroll p WHERE employee_id=target_employee AND period>=month_date-INTERVAL '7 months' AND period<month_date
      AND coalesce(basic_salary,0)>=0 AND coalesce(elaun_kedatangan,0)>=0 AND coalesce(elaun_perkhidmatan,0)>=0 AND coalesce(elaun_kerajinan,0)>=0
      AND coalesce(basic_salary,0)::text NOT IN ('NaN','Infinity','-Infinity') AND coalesce(elaun_kedatangan,0)::text NOT IN ('NaN','Infinity','-Infinity')
      AND coalesce(elaun_perkhidmatan,0)::text NOT IN ('NaN','Infinity','-Infinity') AND coalesce(elaun_kerajinan,0)::text NOT IN ('NaN','Infinity','-Infinity');
  IF previous_pay.count=0 OR previous_pay.basic+previous_pay.attendance+previous_pay.service+previous_pay.diligence<=0 THEN RETURN; END IF;
  -- Older imports lack the pre-deduction snapshot. A return from zero paid
  -- allowance to the configured amount is insufficient evidence of a raise.
  IF previous_pay.attendance=0 AND NOT previous_pay.has_attendance_snapshot THEN
    previous_pay.attendance=greatest(0,coalesce(configured_attendance,0));
  END IF;
  amount=round(greatest(0,current_pay.basic-previous_pay.basic)+greatest(0,current_pay.attendance-previous_pay.attendance)
    +greatest(0,current_pay.service-previous_pay.service)+greatest(0,current_pay.diligence-previous_pay.diligence),2);
  UPDATE app_private.payroll_increment_state SET detected_amount=amount,updated_at=clock_timestamp()
    WHERE employee_id=target_employee AND period=month_date;
  IF amount>0 THEN
    label=upper(to_char(month_date,'MON-YY'))||'/'||trim(trailing '.' from trim(trailing '0' from to_char(amount,'FM999999999990.00')));
    -- A historical import/edit must never replace a later maintained increment.
    IF coalesce(app_private.increment_reference_month(current_details),month_date)<=month_date THEN
      UPDATE public.employee_salary_defaults SET inc_details=label WHERE employee_id=target_employee AND inc_details IS DISTINCT FROM label;
      UPDATE app_private.payroll_increment_state SET applied_inc_details=label WHERE employee_id=target_employee AND period=month_date;
    END IF;
  ELSIF state_row.applied_inc_details IS NOT NULL AND current_details IS NOT DISTINCT FROM state_row.applied_inc_details THEN
    UPDATE public.employee_salary_defaults SET inc_details=state_row.inc_details_before WHERE employee_id=target_employee;
    UPDATE app_private.payroll_increment_state SET applied_inc_details=NULL WHERE employee_id=target_employee AND period=month_date;
  END IF;
END $$;

-- Recheck labels automatically applied by the old calculation. Manually
-- maintained values and saved payroll rows are left alone.
DO $$ DECLARE target record; BEGIN
  FOR target IN
    SELECT s.employee_id,s.period
    FROM app_private.payroll_increment_state s
    JOIN public.employee_salary_defaults d ON d.employee_id=s.employee_id
    WHERE s.applied_inc_details IS NOT NULL AND s.applied_inc_details=d.inc_details
    ORDER BY s.employee_id,s.period DESC
  LOOP
    PERFORM app_private.sync_payroll_increment(target.employee_id,target.period);
  END LOOP;
END $$;
