-- מוחק את משרת הדמה ואת כל מה שנרשם עליה בבדיקה.
delete from applications where job_id = 'test-dummy-0001';
delete from matches where job_id = 'test-dummy-0001';
delete from jobs where id = 'test-dummy-0001';
notify pgrst, 'reload schema';
