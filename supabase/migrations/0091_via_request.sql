-- 29.11.2026, שאול: משרה שנמצאה בחברה של מגייסת שביקש ממנה חברות מתויגת
-- "נמצאה על ידי בקשת חברות". דגל נפרד מ-seo, כדי שלא תופיע במסך הרדאר.
alter table jobs add column if not exists via_request boolean not null default false;
notify pgrst, 'reload schema';
