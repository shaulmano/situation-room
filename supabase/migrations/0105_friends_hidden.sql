-- 9.12.2026: הסרה מרשימת החברים (כפתור X). לא נוגע ב-skipped_at, כדי שלא ישפיע על מסכי הפנייה.
alter table contacts add column if not exists friends_hidden_at timestamptz;
notify pgrst, 'reload schema';
