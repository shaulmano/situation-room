-- 29.11.2026, שאול: הגשה ישירות באתר וגם דרך מכר או HR על אותה משרה.
-- הערוץ נשאר 'internal' (הספירות והחוק של חברות זהב נשענים עליו), והעמודה
-- הזאת רושמת שהוגש גם ישירות.
alter table applications add column if not exists also_direct boolean not null default false;
notify pgrst, 'reload schema';
