-- 7.12.2026: תגובה שגויה של שלומי בלינקו. הטקסט שנרשם הוא שם הקובץ ששאול
-- עצמו שלח, לא משהו שהוא כתב. מנקה רק את שדות התגובה בשורה הזאת.
update contacts
set replied_at = null, reply_text = null, reply_url = null,
    reply_draft = null, reply_done_at = null, reply_pushed_at = null
where id = '9f2267b5-e375-4391-8c15-0baa88f51a5e'
  and reply_text = 'shaul mano CV (קובץ מצורף)';
notify pgrst, 'reload schema';
