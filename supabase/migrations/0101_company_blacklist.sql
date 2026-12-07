-- 7.12.2026, שאול: "לא מעוניין לקבל משרות מהחברה הזאת". הרשימה השחורה היא ברמת החברה, לא המשרה.
-- company_key הוא companyKey(שם החברה) כמו בשאר המערכת. אין כאן שום מידע על אנשים.
create table if not exists company_blacklist (
  company_key text primary key,
  company_name text not null,
  created_at timestamptz not null default now()
);
alter table company_blacklist enable row level security;
drop policy if exists owner_only on company_blacklist;
create policy owner_only on company_blacklist for all
  using (auth.jwt() ->> 'email' = 'shaul.mano@gmail.com')
  with check (auth.jwt() ->> 'email' = 'shaul.mano@gmail.com');
notify pgrst, 'reload schema';
