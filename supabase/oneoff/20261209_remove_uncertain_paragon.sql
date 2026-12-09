-- Tal Ulman: הכותרת אומרת Paragon Cyber, וההצלבה נפלה על "Paragon" לפי המילה הראשונה. לא וודאי, ולכן יורד.
delete from gold_recruiters where profile_url = 'https://www.linkedin.com/in/tal-ulman-3b7755345/';
notify pgrst, 'reload schema';
