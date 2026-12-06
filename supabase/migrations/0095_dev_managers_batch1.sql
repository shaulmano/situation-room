-- מנהלי פיתוח בדרגה שנייה, לתור "בקשות חברות".
--
-- 6.12.2026. שאול: "אתה לא מוצא לי מנהלי פיתוח באנשי קשר לחיבור", ובחר להוסיף אותם
-- לאותה טבלה של המגייסים. אותו כלל כמו 0093: ארבעה שדות בלבד (שם, תפקיד, חברה,
-- קישור פרופיל), ונכנס רק מי שהכותרת בתוצאת החיפוש נוקבת בחברה ובתפקיד פיתוח
-- ניהולי כרגע. "Ex-", "Previously" ו-Team Lead לא נכנסו. הסוג מחושב בתצוגה מהכותרת.
-- אצל מי שכבר קשר מדרגה ראשונה: לא נכנס (נבדק מול contacts בתצוגה).
insert into gold_recruiters (company_id, full_name, headline, profile_url)
select (select id from companies where company_key = v.k order by first_seen_at limit 1),
       v.full_name, v.headline, v.url
from (values
  ('hypernative', 'Lior Betzalel', 'VP R&D at Hypernative', 'https://www.linkedin.com/in/lior-betzalel-99ba1b14/'),
  ('pontera', 'Ortal Israel', 'Software Development Manager at Pontera', 'https://www.linkedin.com/in/ortal-israel-a05373bb/'),
  ('pontera', 'Guy Sheffer', 'Director of R&D Operations at Pontera', 'https://www.linkedin.com/in/guysheffer/'),
  ('easysend', 'Eddie Rozenblat', 'VP R&D at EasySend', 'https://www.linkedin.com/in/eddierozenblat/'),
  ('myheritage', 'Richard Houta', 'Engineering Manager at MyHeritage', 'https://www.linkedin.com/in/richardhouta/'),
  ('myheritage', 'Ran Levy', 'Chief R&D Officer at MyHeritage', 'https://www.linkedin.com/in/ranl1/'),
  ('nanit', 'Tor Ivry', 'Founder & CTO at Nanit', 'https://www.linkedin.com/in/torivry/'),
  ('neema', 'Tom Sircovich', 'VP R&D at Neema', 'https://www.linkedin.com/in/tom-sircovich-59982458/'),
  ('neema', 'Alex Gaskin', 'Engineering Manager at Neema', 'https://www.linkedin.com/in/alex-gaskin-06886571/'),
  ('neema', 'Yuval Giveon', 'CTO & Co-Founder at Neema', 'https://www.linkedin.com/in/yuval-giveon/'),
  ('salto', 'Noam Hammer', 'CTO at Salto', 'https://www.linkedin.com/in/noamhammer/'),
  ('tastewise', 'Eyal Gaon', 'CTO & Co-Founder at Tastewise', 'https://www.linkedin.com/in/eyal-gaon-a8260540/'),
  ('yoobic', 'Avi Haiat', 'CTO at Yoobic', 'https://www.linkedin.com/in/avi-haiat-6823a51/')
) as v(k, full_name, headline, url)
where exists (select 1 from companies c where c.company_key = v.k)
on conflict do nothing;
notify pgrst, 'reload schema';
