ALTER TABLE public.app_user
  ADD COLUMN IF NOT EXISTS is_super_admin boolean NOT NULL DEFAULT false
  CHECK (NOT is_super_admin OR (lower(role) = 'admin' AND employee_id IS NULL));

CREATE UNIQUE INDEX IF NOT EXISTS app_user_single_super_admin
  ON public.app_user (is_super_admin) WHERE is_super_admin;
