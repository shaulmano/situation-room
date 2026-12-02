-- 2.12.2026, שאול: "הסר לעכשיו". מוריד איש קשר מרשימת המטלות עד שתיפתח בחברה שלו משרה חדשה.
-- נפרד מ-skipped_at ("לא לפנות"), שנשאר עד שמחזירים ידנית.
alter table contacts add column if not exists snoozed_at timestamptz;
notify pgrst, 'reload schema';
