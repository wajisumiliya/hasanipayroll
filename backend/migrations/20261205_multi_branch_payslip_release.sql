CREATE FUNCTION public.schedule_branch_payslip_releases(
  p_payroll_month date,
  p_release_at timestamptz,
  p_branch_ids jsonb,
  p_increment_employees jsonb DEFAULT '[]'::jsonb,
  p_notification_title text DEFAULT NULL,
  p_notification_body text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  branch_id text;
  scheduled jsonb;
  payroll_count integer := 0;
  increment_count integer := 0;
BEGIN
  IF coalesce(public.current_app_role(), '') <> 'admin' THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;
  IF jsonb_typeof(p_branch_ids) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Select at least one payroll branch';
  END IF;
  IF jsonb_array_length(p_branch_ids) = 0 THEN
    RAISE EXCEPTION 'Select at least one payroll branch';
  END IF;
  IF EXISTS (
    SELECT FROM jsonb_array_elements(p_branch_ids) AS branch(value)
    WHERE jsonb_typeof(branch.value) <> 'string'
      OR btrim(branch.value #>> '{}') = ''
  ) THEN
    RAISE EXCEPTION 'Invalid payroll branch selection';
  END IF;

  FOR branch_id IN
    SELECT DISTINCT upper(btrim(branch.value))
    FROM jsonb_array_elements_text(p_branch_ids) AS branch(value)
    ORDER BY 1
  LOOP
    scheduled := public.schedule_monthly_payslip_release(
      p_payroll_month, p_release_at, p_increment_employees, branch_id,
      p_notification_title, p_notification_body
    );
    payroll_count := payroll_count + (scheduled ->> 'payroll_count')::integer;
    increment_count := increment_count + (scheduled ->> 'increment_count')::integer;
  END LOOP;

  RETURN jsonb_build_object(
    'payroll_count', payroll_count,
    'increment_count', increment_count,
    'release_at', p_release_at,
    'released', p_release_at <= now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.schedule_branch_payslip_releases(date,timestamptz,jsonb,jsonb,text,text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.schedule_branch_payslip_releases(date,timestamptz,jsonb,jsonb,text,text)
  TO authenticated;
