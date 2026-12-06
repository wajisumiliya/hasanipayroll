CREATE FUNCTION app_private.local_leave_entitlement_2027(
  joining_date date, address text, as_of date
)
RETURNS TABLE (annual_days integer, medical_days integer)
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog AS $$
  SELECT
    CASE WHEN joining_date IS NULL OR joining_date > as_of THEN 0
         WHEN joining_date <= DATE '2022-01-01' THEN 16
         WHEN joining_date <= DATE '2025-01-01' THEN 12 ELSE 8 END,
    CASE WHEN joining_date IS NULL OR joining_date > as_of THEN 0
         WHEN joining_date <= DATE '2022-01-01' THEN 22
         WHEN joining_date <= DATE '2025-01-01' THEN 18 ELSE 14 END
  WHERE as_of >= DATE '2027-01-01' AND coalesce(address, '') NOT ILIKE '%FRN%';
$$;

REVOKE ALL ON FUNCTION app_private.local_leave_entitlement_2027(date,text,date)
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION app_private.closed_month_leave_balances(
  target_employee text,
  as_of date DEFAULT (now() AT TIME ZONE 'Asia/Kuala_Lumpur')::date
)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = pg_catalog AS $$
  WITH cutoff AS (
    SELECT date_trunc('month', as_of)::date AS current_month
  )
  SELECT jsonb_build_object(
    'through_month', to_char(c.current_month - 1, 'YYYY-MM'),
    'entitlement_year', CASE WHEN entitlement.annual_days IS NOT NULL THEN 2027 END,
    'annual_taken', CASE WHEN baseline.al IS NOT NULL THEN used.al END,
    'medical_taken', CASE WHEN baseline.mc IS NOT NULL THEN used.mc END,
    'annual_remaining', baseline.al - used.al,
    'medical_remaining', baseline.mc - used.mc
  )
  FROM public.employees e CROSS JOIN cutoff c
  LEFT JOIN LATERAL app_private.local_leave_entitlement_2027(
    e.joining_date, e.address, as_of
  ) entitlement ON true
  CROSS JOIN LATERAL (
    SELECT
      CASE WHEN e.annual_leave_balance_month < c.current_month
                  AND (entitlement.annual_days IS NULL OR
                       e.annual_leave_balance_month >= DATE '2027-01-01')
           THEN e.annual_leave_balance ELSE entitlement.annual_days END AS al,
      CASE WHEN e.medical_leave_opening_month < c.current_month
                  AND (entitlement.medical_days IS NULL OR
                       e.medical_leave_opening_month >= DATE '2027-01-01')
           THEN e.medical_leave_balance ELSE entitlement.medical_days END AS mc,
      CASE WHEN e.annual_leave_balance_month < c.current_month
                  AND (entitlement.annual_days IS NULL OR
                       e.annual_leave_balance_month >= DATE '2027-01-01')
           THEN e.annual_leave_balance_month + interval '1 month'
           WHEN entitlement.annual_days IS NOT NULL THEN DATE '2027-01-01' END AS al_from,
      CASE WHEN e.medical_leave_opening_month < c.current_month
                  AND (entitlement.medical_days IS NULL OR
                       e.medical_leave_opening_month >= DATE '2027-01-01')
           THEN e.medical_leave_opening_month + interval '1 month'
           WHEN entitlement.medical_days IS NOT NULL THEN DATE '2027-01-01' END AS mc_from
  ) baseline
  CROSS JOIN LATERAL (
    SELECT
      count(DISTINCT a.attendance_date) FILTER (
        WHERE upper(trim(a.status)) IN ('AL', 'ANNUAL LEAVE')
          AND a.attendance_date >= baseline.al_from
      ) AS al,
      count(DISTINCT a.attendance_date) FILTER (
        WHERE upper(trim(a.status)) IN ('MC', 'MEDICAL LEAVE')
          AND a.attendance_date >= baseline.mc_from
      ) AS mc
    FROM public.attendance a
    WHERE a.employee_id = e.employee_id
      AND a.attendance_date >= least(baseline.al_from, baseline.mc_from)
      AND a.attendance_date < c.current_month
      AND upper(trim(a.status)) IN ('AL', 'ANNUAL LEAVE', 'MC', 'MEDICAL LEAVE')
  ) used
  WHERE e.employee_id = target_employee;
$$;
