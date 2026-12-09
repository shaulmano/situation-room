-- מנהלי פיתוח בדרגה שנייה, מנה שביעית: חברות סייבר שעוד לא היה בהן אף אחד (9.12.2026).
-- אותם כללים כמו 0095: ארבעה שדות בלבד, ונכנס רק מי שהכותרת נוקבת בחברה ובתפקיד פיתוח ניהולי כרגע.
-- חיפוש בלינקדאין לפי החברה, דרגה שנייה בלבד, בלי כניסה לפרופילים.
insert into gold_recruiters (company_id, full_name, headline, profile_url)
select (select id from companies where company_key = v.k order by first_seen_at limit 1),
       v.full_name, v.headline, v.url
from (values
  ('akeyless', 'Eyal Porat', 'VP Engineering at Akeyless', 'https://www.linkedin.com/in/eyalpo/'),
  ('akeyless', 'Refael Angel', 'Co-Founder & CTO at Akeyless', 'https://www.linkedin.com/in/refael-angel-571a1050/'),
  ('algosec', 'Avishai Wool', 'CTO at AlgoSec', 'https://www.linkedin.com/in/avishaiwool/'),
  ('algosec', 'Dovev Liberman', 'Director of Software Development at AlgoSec', 'https://www.linkedin.com/in/dovev-liberman/'),
  ('anecdotes', 'Roee Poleg', 'VP R&D at anecdotes.ai', 'https://www.linkedin.com/in/roee-poleg-35973256/'),
  ('aquasecurity', 'Roy Zvibel', 'Sr. Director of Engineering, Runtime @ Aqua Security', 'https://www.linkedin.com/in/royzvibel/'),
  ('aquasecurity', 'Nir Barak', 'Director of Engineering at Aqua Security', 'https://www.linkedin.com/in/nir-barak-264501/'),
  ('armis', 'Adir Semana', 'Senior Software Engineering Manager at Armis', 'https://www.linkedin.com/in/adir-semana/'),
  ('armis', 'Gilad Shelef', 'VP of Engineering at Armis', 'https://www.linkedin.com/in/gilad-shelef-7638a6a5/'),
  ('armis', 'Elad Ben-Akoune', 'VP Engineering at Armis', 'https://www.linkedin.com/in/elad-ben-akoune-7b75442b/'),
  ('armis', 'Aviram Cohen', 'Chief R&D Officer at Armis', 'https://www.linkedin.com/in/aviramcohen/'),
  ('armis', 'Gil Dar', 'VP of Engineering, Platform and MDS at Armis', 'https://www.linkedin.com/in/gil-dar-70718383/'),
  ('armis', 'Shiri Ladelsky', 'VP of Engineering at Armis', 'https://www.linkedin.com/in/shiriladelsky/'),
  ('axonius', 'Tomer Shraga', 'Director of Engineering @ Axonius', 'https://www.linkedin.com/in/tomershraga/'),
  ('axonius', 'Tal Maron', 'Director of Engineering @ Axonius', 'https://www.linkedin.com/in/tal-maron-0b7589208/'),
  ('axonius', 'Michael Gershtein', 'Director of Engineering at Axonius', 'https://www.linkedin.com/in/michael-gershtein/'),
  ('axonius', 'Alon Dener', 'SVP of Engineering at Axonius', 'https://www.linkedin.com/in/alon-dener-2767b6191/'),
  ('cellebrite', 'Iftach Smith', 'Executive VP of R&D at Cellebrite', 'https://www.linkedin.com/in/iftach-smith-ba77964/'),
  ('cellebrite', 'Keren Kroglen', 'VP R&D at Cellebrite', 'https://www.linkedin.com/in/keren-kroglen-287747/'),
  ('cellebrite', 'Eyal Koshet', 'Director of Engineering & Integration at Cellebrite', 'https://www.linkedin.com/in/eyal-koshet-02a192a/'),
  ('cellebrite', 'Yarin Slivka', 'R&D Director, AI Enablement @ Cellebrite', 'https://www.linkedin.com/in/yarin-slivka/'),
  ('cellebrite', 'Gil Kaminker', 'VP R&D, Cellebrite Labs', 'https://www.linkedin.com/in/gil-kaminker-a94042120/')
) as v(k, full_name, headline, url)
where exists (select 1 from companies c where c.company_key = v.k)
  and not exists (select 1 from gold_recruiters g where g.profile_url = v.url)
on conflict do nothing;
notify pgrst, 'reload schema';
