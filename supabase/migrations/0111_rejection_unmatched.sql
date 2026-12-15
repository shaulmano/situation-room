-- 15.12.2026, שאול: "תסמן, ואם לא מצליח לאמת עדכן אותי בחדר מצב".
-- מייל דחייה שהמערכת לא הצליחה לשייך להגשה אחת בוודאות לא מסומן, והוא נשמר
-- כאן כדי שיופיע במסך ההגשות ולא יישאר רק ביומן של הריצה.
-- המפתח נגזר מהמייל (שולח, נושא, תאריך), ולכן ריצה חוזרת על אותו חלון לא מכפילה.
create table if not exists rejection_unmatched (
  id text primary key,
  company text,
  role text,
  subject text,
  rejected_at timestamptz,
  reason text,
  found_at timestamptz not null default now(),
  dismissed_at timestamptz
);
alter table rejection_unmatched enable row level security;
drop policy if exists owner_only on rejection_unmatched;
create policy owner_only on rejection_unmatched for all
  using (auth.jwt() ->> 'email' = 'shaul.mano@gmail.com')
  with check (auth.jwt() ->> 'email' = 'shaul.mano@gmail.com');
notify pgrst, 'reload schema';
