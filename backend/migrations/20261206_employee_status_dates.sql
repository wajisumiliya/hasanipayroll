ALTER TABLE public.employees
  ADD COLUMN resignation_date date,
  ADD COLUMN vacation_start_date date,
  ADD COLUMN vacation_end_date date,
  ADD COLUMN vacation_follow_up text,
  ADD COLUMN vacation_arrival_date date;

CREATE FUNCTION public.validate_employee_status_dates()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  status_changed boolean := true;
  vacation_changed boolean := true;
  today date := (now() AT TIME ZONE 'Asia/Kuala_Lumpur')::date;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.is_active IS DISTINCT FROM OLD.is_active
       AND NEW.employment_status IS NOT DISTINCT FROM OLD.employment_status THEN
      NEW.employment_status := CASE WHEN NEW.is_active THEN 'active' ELSE 'resigned' END;
    END IF;
    status_changed := NEW.employment_status IS DISTINCT FROM OLD.employment_status;
    vacation_changed := NEW.vacation_start_date IS DISTINCT FROM OLD.vacation_start_date
      OR NEW.vacation_end_date IS DISTINCT FROM OLD.vacation_end_date;
  END IF;

  IF NEW.employment_status = 'resigned' THEN
    IF NEW.resignation_date IS NULL AND
      (status_changed OR NEW.resignation_date IS DISTINCT FROM OLD.resignation_date) THEN
      RAISE EXCEPTION 'Resignation date is required';
    END IF;
  END IF;

  IF NEW.employment_status = 'vacation' AND (status_changed OR vacation_changed) THEN
    IF NEW.vacation_start_date IS NULL OR NEW.vacation_end_date IS NULL
       OR NEW.vacation_end_date < NEW.vacation_start_date THEN
      RAISE EXCEPTION 'Vacation requires start and end dates in chronological order';
    END IF;
    NEW.vacation_follow_up := NULL;
    NEW.vacation_arrival_date := NULL;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.employment_status = 'vacation'
     AND NEW.employment_status = 'active' AND OLD.vacation_end_date < today
     AND (NEW.vacation_arrival_date IS NULL
          OR nullif(btrim(NEW.vacation_follow_up), '') IS NULL) THEN
    RAISE EXCEPTION 'Confirm the arrival date and save a follow-up note before marking this overdue employee active';
  END IF;

  IF NEW.vacation_arrival_date IS NOT NULL AND
     (TG_OP = 'INSERT' OR NEW.vacation_arrival_date IS DISTINCT FROM OLD.vacation_arrival_date) THEN
    IF NEW.vacation_start_date IS NULL OR NEW.vacation_end_date IS NULL
       OR NEW.vacation_arrival_date < NEW.vacation_start_date
       OR NEW.vacation_arrival_date > today
       OR nullif(btrim(NEW.vacation_follow_up), '') IS NULL THEN
      RAISE EXCEPTION 'Arrival confirmation requires a follow-up note and a valid arrival date';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Run after the existing trigger that derives employment status from is_active.
CREATE TRIGGER zz_validate_employee_status_dates
BEFORE INSERT OR UPDATE ON public.employees
FOR EACH ROW EXECUTE FUNCTION public.validate_employee_status_dates();
