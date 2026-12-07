-- 7.12.2026, שאול: משרת דמה לבדיקת מהירות שמירה. מסומנת בבירור כבדיקה, ללא חברים, ותימחק אחרי הבדיקה.
insert into jobs (id, title, company, source, url, location, posted, first_seen, last_seen, on_target)
values ('test-dummy-0001', 'משרת בדיקה (למחיקה)', 'חברת בדיקה', 'TEST', 'https://example.com/test-dummy-0001', 'תל אביב', current_date, now(), now(), true)
on conflict (id) do update set first_seen = now(), last_seen = now(), on_target = true, dismissed_at = null, closed_at = null;
notify pgrst, 'reload schema';
