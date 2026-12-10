-- עובדי Apptor AI לבקשות חברות. 10.12.2026, שאול ביקש במפורש, החלטה חד פעמית לחברה הזאת:
-- כל העובדים ולא רק גיוס. ארבעה שדות בלבד: שם, תפקיד, חברה וקישור. נכנסו רק מי שהכותרת שלו נוקבת באפטור
-- ויש לו כפתור התחברות. לא נכנסו: משקיע, מי שהכותרת בלי שם החברה, ומי שאין לו אפשרות התחברות.
insert into companies (registry_id, name, company_key, source, region)
select 'manual-apptorai', 'Apptor AI', 'apptorai', 'manual', 'gush_dan'
where not exists (select 1 from companies c where c.company_key in ('apptorai','apptor'));

insert into gold_recruiters (company_id, full_name, headline, profile_url)
select (select id from companies where company_key in ('apptorai','apptor') order by first_seen_at limit 1), v.n, v.h, v.u
from (values
 ('Yoav Shpringer','Co-Founder & CEO at Apptor.AI','https://www.linkedin.com/in/yoav-shpringer'),
 ('Gilad Ezra','Co-founder & CTO at Apptor.AI','https://www.linkedin.com/in/gilad-ezra-2a90931ba'),
 ('Idan Miran','Head of Operations at Apptor-AI','https://www.linkedin.com/in/imiran'),
 ('Maor Ofek','Software Engineering Team Lead at Apptor-AI','https://www.linkedin.com/in/maor-ofek'),
 ('Ran Margalit','Senior Founding Engineer at Apptor-AI','https://www.linkedin.com/in/ran-margalit-9ab3351a2'),
 ('Maital Mann','Solutions Engineer at Apptor-AI','https://www.linkedin.com/in/maital-mann-145b4a268'),
 ('Michal Gelber','Solutions Engineer at Apptor AI','https://www.linkedin.com/in/michal-gelber'),
 ('Ofek Glik','Data Scientist at Apptor-AI','https://www.linkedin.com/in/ofek-glik-a83a57236'),
 ('Elazar Fine','Software Engineer at Apptor-AI','https://www.linkedin.com/in/e-fine'),
 ('Ido Amdurski','Full Stack Engineer at Apptor-AI','https://www.linkedin.com/in/ido-amdurski-974892220')
) as v(n,h,u)
where not exists (select 1 from gold_recruiters g where g.profile_url = v.u)
  and not exists (select 1 from contacts c where c.linkedin_url = v.u);
notify pgrst, 'reload schema';
