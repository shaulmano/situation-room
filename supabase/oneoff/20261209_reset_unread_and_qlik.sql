-- 9.12.2026: מחיקת שורות "לא נקרא" (לבדיקה חוזרת עם קורא ה-ATS) ושורת Qlik שנוצרה לפני תיקון הסינון.
delete from company_job_checks where status = 'unread' and coalesce(note,'') not like 'no site%';
delete from company_job_checks where jobs::text like '%A Leader in Data Quality%';
