-- 23.12.2026. התראת האבטחה של Supabase מ-22.12: rls_disabled_in_public על boards.
--
-- 1. boards נוצרה ב-0046 בלי RLS, ולכן כל מי שמחזיק את מפתח ה-anon הציבורי
--    יכול היה לקרוא, לשנות ולמחוק בה. נבדק לפני התיקון: אין בקוד שום
--    `.from('boards')`, והסקריפטים (boards.py, seo_jobs.py) כותבים דרך ה-Management
--    API ברמת postgres, שעוקף RLS. לכן ההפעלה לא חוסמת אף נתיב קיים.
-- 2. אותה מדיניות owner_only, מועתקת מ-job_connect_asks כמו ב-0106.
alter table boards enable row level security;
drop policy if exists owner_only on boards;
do $$
declare q text; w text;
begin
  select qual, with_check into q, w from pg_policies
   where tablename = 'job_connect_asks' and policyname = 'owner_only';
  if q is null then raise exception 'owner_only policy not found on job_connect_asks'; end if;
  execute format('create policy owner_only on boards for all using (%s) with check (%s)', q, coalesce(w, q));
end $$;

-- 3. הטריגר של 0112 קורא את boards. עם RLS פעיל, כותב שאינו הבעלים היה רואה
--    טבלה ריקה, והסימון "בתולית" היה נעלם בשקט. security definer מחזיר לו
--    את הקריאה, ו-search_path קבוע מונע הסטת שמות.
create or replace function jobs_mark_experiment() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.experiment_at is null and exists (
    select 1 from boards b
    where b.experiment and new.url like b.url || '/%'
  ) then
    new.experiment_at := now();
  end if;
  return new;
end $$;

-- 4. אזהרות function_search_path_mutable. שמות החלקים בתוך הפונקציות הם של
--    public ושל pg_catalog בלבד, ולכן קיבוע המסלול לא משנה התנהגות.
alter function contact_to_posters() set search_path = public, pg_temp;
alter function job_poster_known() set search_path = public, pg_temp;
alter function jobs_touch() set search_path = public, pg_temp;
alter function name_key(text) set search_path = public, pg_temp;
alter function poster_to_contact() set search_path = public, pg_temp;
alter function reached_at(contacts) set search_path = public, pg_temp;
alter function slug_of(text) set search_path = public, pg_temp;
alter function update_updated_at() set search_path = public, pg_temp;

-- 5. פונקציות טריגר אינן צריכות EXECUTE לאף תפקיד: ההרשאה נבדקת ביצירת
--    הטריגר ולא בהפעלתו. בלי זה הן נחשפות כ-RPC ב-PostgREST.
--    name_key, slug_of ו-reached_at נשארות פתוחות, כי טריגרים שרצים בהרשאת
--    הכותב קוראים להן.
revoke execute on function contact_to_posters() from public, anon, authenticated;
revoke execute on function job_poster_known() from public, anon, authenticated;
revoke execute on function jobs_touch() from public, anon, authenticated;
revoke execute on function poster_to_contact() from public, anon, authenticated;
revoke execute on function update_updated_at() from public, anon, authenticated;
revoke execute on function jobs_mark_experiment() from public, anon, authenticated;

-- 6. security definer שנקראות ממשתמש מחובר בלבד. anon לא צריך אותן.
--    is_owner נשארת ל-authenticated כי מדיניות RLS של profiles ו-invites קוראת לה.
revoke execute on function is_owner() from public, anon;
revoke execute on function redeem_invite() from public, anon;
revoke execute on function remove_person(uuid) from public, anon;
grant execute on function is_owner() to authenticated, service_role;
grant execute on function redeem_invite() to authenticated, service_role;
grant execute on function remove_person(uuid) to authenticated, service_role;

notify pgrst, 'reload schema';
