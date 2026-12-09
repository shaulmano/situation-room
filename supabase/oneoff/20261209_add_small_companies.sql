-- 9.12.2026, שאול: "אני רוצה גם חברות מתחת ל 50 איש". מנהלי פיתוח שנמצאו בחיפוש כללי בלינקדאין בחברות שאינן
-- ברשם (techmap) לא יכלו להיכנס, כי gold_recruiters דורש company_id. כאן נוספות החברות עצמן: שם בלבד, בלי גודל ובלי קטגוריה
-- (לא ידוע, לא מנחשים). registry_id סינתטי, כדי שהסנכרון היומי של הרשם לא ידרוס אותן.
insert into companies (registry_id, name, company_key, source)
select 'linkedin:' || lower(regexp_replace(n, '[^A-Za-z0-9]', '', 'g')), n, lower(regexp_replace(n, '[^A-Za-z0-9]', '', 'g')), 'linkedin'
from unnest(array['Sinova Development','Dropit','Novee Security','Ontopo','Aerodrome Group','R-MOR','WithWings','LogOn Software','Hitechzone','Rapyd','env zero','LevelBlue','Imagestore','Rein','Olive','Sepio','Top Group','Paragon Cyber','ZuzAI','OHM Power Solutions']) as n
where not exists (select 1 from companies c where c.company_key = lower(regexp_replace(n, '[^A-Za-z0-9]', '', 'g')))
on conflict (registry_id) do nothing;
notify pgrst, 'reload schema';
