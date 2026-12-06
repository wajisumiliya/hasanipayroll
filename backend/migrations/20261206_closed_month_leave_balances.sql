ALTER TABLE public.employees ADD COLUMN annual_leave_balance_month date
  CHECK (EXTRACT(DAY FROM annual_leave_balance_month) = 1);

-- The balances already uploaded to the employee directory are October closings.
UPDATE public.employees
SET annual_leave_balance_month = DATE '2026-10-01'
WHERE annual_leave_balance IS NOT NULL AND annual_leave_balance_month IS NULL;

CREATE FUNCTION app_private.closed_month_leave_balances(
  target_employee text,
  as_of date DEFAULT (now() AT TIME ZONE 'Asia/Kuala_Lumpur')::date
)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = pg_catalog AS $$
  WITH cutoff AS (
    SELECT date_trunc('month', as_of)::date AS current_month
  )
  SELECT jsonb_build_object(
    'through_month', to_char(c.current_month - 1, 'YYYY-MM'),
    'annual_taken', CASE WHEN e.annual_leave_balance_month IS NOT NULL THEN used.al END,
    'medical_taken', CASE WHEN e.medical_leave_opening_month IS NOT NULL THEN used.mc END,
    'annual_remaining', CASE WHEN e.annual_leave_balance_month IS NOT NULL
      AND e.annual_leave_balance_month < c.current_month
      THEN e.annual_leave_balance - used.al END,
    'medical_remaining', CASE WHEN e.medical_leave_opening_month IS NOT NULL
      AND e.medical_leave_opening_month < c.current_month
      THEN e.medical_leave_balance - used.mc END
  )
  FROM public.employees e CROSS JOIN cutoff c
  CROSS JOIN LATERAL (
    SELECT
      count(DISTINCT a.attendance_date) FILTER (
        WHERE upper(trim(a.status)) IN ('AL', 'ANNUAL LEAVE')
          AND a.attendance_date >= e.annual_leave_balance_month + interval '1 month'
      ) AS al,
      count(DISTINCT a.attendance_date) FILTER (
        WHERE upper(trim(a.status)) IN ('MC', 'MEDICAL LEAVE')
          AND a.attendance_date >= e.medical_leave_opening_month + interval '1 month'
      ) AS mc
    FROM public.attendance a
    WHERE a.employee_id = e.employee_id
      AND a.attendance_date >= least(e.annual_leave_balance_month, e.medical_leave_opening_month) + interval '1 month'
      AND a.attendance_date < c.current_month
      AND upper(trim(a.status)) IN ('AL', 'ANNUAL LEAVE', 'MC', 'MEDICAL LEAVE')
  ) used
  WHERE e.employee_id = target_employee;
$$;

REVOKE ALL ON FUNCTION app_private.closed_month_leave_balances(text,date)
  FROM PUBLIC, anon, authenticated;
