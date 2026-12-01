BEGIN;
ALTER TABLE public.app_user
  ADD COLUMN IF NOT EXISTS admin_scope jsonb,
  ADD COLUMN IF NOT EXISTS admin_delegations text[] NOT NULL DEFAULT '{}';

ALTER TABLE public.payroll ADD COLUMN IF NOT EXISTS review_branch_id text;

CREATE SCHEMA IF NOT EXISTS app_private;
CREATE TABLE IF NOT EXISTS app_private.hasani_admin_settings (
  key text PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT true,
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO app_private.hasani_admin_settings (key)
VALUES ('branch_login'), ('employee_login'), ('payroll_generation'), ('payslip_publishing')
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION app_private.enforce_hasani_payroll_controls()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF TG_OP = 'INSERT' AND EXISTS (
    SELECT 1 FROM app_private.hasani_admin_settings WHERE key = 'payroll_generation' AND NOT enabled
  ) THEN
    RAISE EXCEPTION 'Payroll generation is disabled.' USING ERRCODE = '42501';
  END IF;
  IF NEW.is_published AND
     (TG_OP = 'INSERT' OR NOT coalesce(OLD.is_published, false) OR OLD.release_at IS DISTINCT FROM NEW.release_at)
     AND EXISTS (
       SELECT 1 FROM app_private.hasani_admin_settings WHERE key = 'payslip_publishing' AND NOT enabled
     ) THEN
    RAISE EXCEPTION 'Payslip publishing is disabled.' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    NEW.review_branch_id := OLD.review_branch_id;
  ELSE
    NEW.review_branch_id := NULL;
    -- Preserve the assigned branch at generation time for the current or a
    -- future month. Backdated rows require recorded historical branch data.
    IF NEW.period >= date_trunc('month', now() AT TIME ZONE 'Asia/Kuala_Lumpur')::date THEN
      SELECT b.id INTO NEW.review_branch_id
      FROM public.employees e JOIN public.branches b
        ON b.id = coalesce(nullif(e.payroll_branch_id, ''), nullif(e.branch_id, ''))
      WHERE e.employee_id = NEW.employee_id;
    END IF;
  END IF;
  RETURN NEW;
END
$$;
DROP TRIGGER IF EXISTS hasani_payroll_controls ON public.payroll;
CREATE TRIGGER hasani_payroll_controls BEFORE INSERT OR UPDATE ON public.payroll
  FOR EACH ROW EXECUTE FUNCTION app_private.enforce_hasani_payroll_controls();
COMMIT;
