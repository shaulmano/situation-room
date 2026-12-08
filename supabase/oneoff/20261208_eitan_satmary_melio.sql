-- איתן סתמרי: CISO ב-Melio (בייצוא הישן הוא רשום במכון הטכנולוגי חולון). שורה אחת, באישור שאול.
update contacts
set company = 'Melio', company_key = 'melio', title = 'CISO'
where id = 'a200bae0-461a-46e6-a3dd-d068b85756f2'
  and company_key = 'holoninstituteoftechnology';
notify pgrst, 'reload schema';
