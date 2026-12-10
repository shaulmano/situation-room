-- משרות שסגרתי ידנית ברשימת "משרה מתאימה בחברה של חבר". הבדיקה הלילית כותבת jobs ולא נוגעת בעמודה הזאת.
alter table company_job_checks add column if not exists closed_urls jsonb not null default '[]'::jsonb;
notify pgrst, 'reload schema';
