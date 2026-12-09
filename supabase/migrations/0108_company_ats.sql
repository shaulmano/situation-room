-- 9.12.2026. איזה לוח גיוס (Greenhouse, Lever, Ashby, Workable) שייך לאיזו חברה. נמצא פעם אחת ונקרא כל לילה ישירות מה-API.
create table if not exists company_ats (
  company_key text primary key,
  company text not null,
  kind text not null,
  slug text not null,
  verified text not null default 'name',   -- name = שם הלוח זהה לשם החברה, slug = הכינוי זהה בדיוק
  found_at timestamptz not null default now()
);
alter table company_ats enable row level security;
drop policy if exists owner_only on company_ats;
do $$
declare q text; w text;
begin
  select qual, with_check into q, w from pg_policies where tablename = 'job_connect_asks' and policyname = 'owner_only';
  if q is null then raise exception 'owner_only policy not found on job_connect_asks'; end if;
  execute format('create policy owner_only on company_ats for all using (%s) with check (%s)', q, coalesce(w, q));
end $$;
notify pgrst, 'reload schema';
