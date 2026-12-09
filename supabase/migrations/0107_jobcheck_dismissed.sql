-- 9.12.2026, שאול: "אם יש משרה והיא טובה אבל אני לא רוצה את החברה אין לי אפשרות לוותר".
-- ויתור ברמת החברה: היא יוצאת מהבלוק, מהספירה ומהבדיקה הלילית. הבדיקה הלילית
-- לא נוגעת בעמודה הזאת (ה-upsert שלה לא מציין אותה), ולכן ויתור לא נמחק בריצה הבאה.
alter table company_job_checks add column if not exists dismissed_at timestamptz;
notify pgrst, 'reload schema';
