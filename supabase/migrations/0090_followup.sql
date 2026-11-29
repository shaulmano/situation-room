-- 29.11.2026, שאול: כפתור פולו אפ למשרה שהוגשה לפני שבוע ומעלה.
-- מתי נשלח הפולו אפ האחרון. ריק אומר שעוד לא נשלח.
alter table applications add column if not exists followup_at timestamptz;
notify pgrst, 'reload schema';
