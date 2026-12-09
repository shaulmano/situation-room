-- 9.12.2026. בדיקת משרה פתוחה בחברה בדפדפן אמיתי על הראנר (jobcheck.yml).
-- שורה אחת לחברה: הבדיקה האחרונה. לא נשמר שום מידע על אנשים.
create table if not exists company_job_checks (
  company_key text primary key,
  company text not null,
  status text not null default 'running',   -- running | found | none | unread | error
  jobs jsonb not null default '[]'::jsonb,
  note text,
  requested_at timestamptz not null default now(),
  checked_at timestamptz
);
alter table company_job_checks enable row level security;
drop policy if exists owner_only on company_job_checks;
-- אותה מדיניות בעלים כמו ב-job_connect_asks, מועתקת משם ולא מוקלדת כאן.
do $$
declare q text; w text;
begin
  select qual, with_check into q, w from pg_policies
   where tablename = 'job_connect_asks' and policyname = 'owner_only';
  if q is null then raise exception 'owner_only policy not found on job_connect_asks'; end if;
  execute format('create policy owner_only on company_job_checks for all using (%s) with check (%s)', q, coalesce(w, q));
end $$;
notify pgrst, 'reload schema';
