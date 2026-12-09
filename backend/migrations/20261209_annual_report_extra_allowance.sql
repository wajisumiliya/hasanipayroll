ALTER TABLE public.employee_salary_defaults
  ADD COLUMN IF NOT EXISTS annual_report_extra_allowance numeric(12,2)
  NOT NULL DEFAULT 0 CHECK (annual_report_extra_allowance BETWEEN 0 AND 9999999999.99);

COMMENT ON COLUMN public.employee_salary_defaults.annual_report_extra_allowance IS
  'Display supplement for the annual salary report Elaun column only.';
