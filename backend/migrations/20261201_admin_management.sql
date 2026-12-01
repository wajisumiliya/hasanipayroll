ALTER TABLE public.app_user
  ADD COLUMN IF NOT EXISTS admin_session_version integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS admin_last_login timestamptz;
