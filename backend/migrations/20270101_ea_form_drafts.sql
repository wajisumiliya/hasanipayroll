-- Private working copies are never employee-visible or reachable via the generic data API.
CREATE TABLE IF NOT EXISTS app_private.employee_ea_form_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id text NOT NULL REFERENCES public.employees(employee_id) ON UPDATE CASCADE ON DELETE CASCADE,
  tax_year integer NOT NULL CHECK (tax_year BETWEEN 2000 AND 2100),
  form_data jsonb NOT NULL CHECK (jsonb_typeof(form_data) = 'object'),
  generated_by text NOT NULL,
  generated_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, tax_year)
);
REVOKE ALL ON app_private.employee_ea_form_drafts FROM PUBLIC, anon, authenticated;
