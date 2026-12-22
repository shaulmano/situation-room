-- קוביית "ניסוי".
--
-- ‏22.12.2026. שאול: "תייצר קוביה חדשה שנקראת ניסוי שלא אלך לאיבוד. לא משרות
-- שקיימות מהסריקה האחרת, לא משרות שהוגשו ולא משרות שויתרתי. רק משרות בתוליות
-- שפעם ראשונה מצאת."
--
-- **"בתולית" מוגדר בכתיבה ולא בתצוגה.** `jobs.experiment_at` נכתב פעם אחת,
-- ברגע שהשורה נוצרת, ורק אם הכתובת שלה יושבת תחת לוח שסומן `boards.experiment`.
-- משרה שכבר הייתה ב-jobs מכל סריקה אחרת לא נוצרת מחדש, ולכן לא מקבלת סימון.
-- סימון שנכתב בזמן התצוגה היה מתעדכן בכל ריצה ומחזיר משרות ישנות.
alter table boards add column if not exists experiment boolean not null default false;
alter table jobs add column if not exists experiment_at timestamptz;

create index if not exists jobs_experiment_idx on jobs (first_seen desc)
  where experiment_at is not null and dismissed_at is null and closed_at is null;

create or replace function jobs_mark_experiment() returns trigger
language plpgsql as $$
begin
  if new.experiment_at is null and exists (
    select 1 from boards b
    where b.experiment and new.url like b.url || '/%'
  ) then
    new.experiment_at := now();
  end if;
  return new;
end $$;

drop trigger if exists jobs_mark_experiment_t on jobs;
create trigger jobs_mark_experiment_t before insert on jobs
  for each row execute function jobs_mark_experiment();

-- ארבעה עשר הלוחות שנוספו ב-22.12.2026 מתוך קישורי coref שפורסמו בפומבי.
-- לפי שם החברה כפי שנרשם ב-boards_add, ולא לפי כתובת שנכתבת כאן ידנית.
update boards set experiment = true where company in (
  'Orbit Communication Systems','Taro Pharmaceutical','Mayven','PassportCard','VPG',
  'Mind Security','Once HR','Gilat','Autobrains','Chargeflow','UpPro','Freightos',
  'Superplay','Playstudios'
) and discovered_at >= '2026-12-22';

-- משרות שנכנסו מאותם לוחות בריצה הראשונה, לפני שהטריגר היה קיים.
-- רק מי שנוצרה אחרי שהלוח נרשם, כלומר לא הייתה קיימת קודם מסריקה אחרת.
update jobs j set experiment_at = j.first_seen
from boards b
where b.experiment and j.url like b.url || '/%'
  and j.experiment_at is null
  and j.first_seen >= b.discovered_at;

notify pgrst, 'reload schema';
