DROP POLICY IF EXISTS "Anyone can read staff" ON public.staff_members;
DROP POLICY IF EXISTS "Anyone can insert staff" ON public.staff_members;
DROP POLICY IF EXISTS "Anyone can update staff" ON public.staff_members;
ALTER TABLE public.staff_members ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.staff_department_assignments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can read staff department assignments" ON public.staff_department_assignments;
DROP POLICY IF EXISTS "Anyone can insert staff department assignments" ON public.staff_department_assignments;
DROP POLICY IF EXISTS "Anyone can update staff department assignments" ON public.staff_department_assignments;
DROP POLICY IF EXISTS "Anyone can delete staff department assignments" ON public.staff_department_assignments;

DROP POLICY IF EXISTS "Anyone can insert reports" ON public.daily_reports;
DROP POLICY IF EXISTS "Anyone can read reports" ON public.daily_reports;
DROP POLICY IF EXISTS "Anyone can insert entries" ON public.report_entries;
DROP POLICY IF EXISTS "Anyone can read entries" ON public.report_entries;

DROP POLICY IF EXISTS "Anyone can read timesheets" ON public.timesheets;
DROP POLICY IF EXISTS "Anyone can insert timesheets" ON public.timesheets;
ALTER TABLE public.daily_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.timesheets ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_staff_members_is_active_name
  ON public.staff_members (is_active, name);
