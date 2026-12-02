CREATE SCHEMA IF NOT EXISTS app_private;
CREATE TABLE IF NOT EXISTS app_private.hasani_payroll_rules (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  setting text NOT NULL CHECK (setting IN (
    'normal_overtime_multiplier', 'overtime_cutoff', 'shortage_waiver',
    'elaun_kedatangan', 'elaun_perkhidmatan', 'elaun_kerajinan', 'elaun_makanan'
  )),
  employee_id text,
  effective_month date NOT NULL CHECK (extract(day FROM effective_month) = 1),
  value numeric(12,4) CHECK (value >= 0),
  reason text NOT NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hasani_payroll_rules_lookup
  ON app_private.hasani_payroll_rules (setting, employee_id, effective_month DESC, id DESC);
REVOKE ALL ON app_private.hasani_payroll_rules FROM PUBLIC;
