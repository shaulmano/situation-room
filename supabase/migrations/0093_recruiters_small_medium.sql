-- מגייסים ואנשי HR בחברות קטנות ובינוניות, לתור "בקשות חברות".
--
-- 30.11.2026. שאול ביקש להגדיל את מעגל הקשרים, ואישר שמירה של ארבעה שדות
-- בלבד על דרגה שנייה: שם, תפקיד, חברה וקישור פרופיל. לא נשמר שום דבר אחר.
-- כמו 0080: נכנס רק מי שהכותרת נוקבת בחברה ובתפקיד גיוס או HR.
-- ב-Danielle Arbel (OX), Shira Navon (Atera) ועוד דרגה ראשונה: לא נכנסו, הם כבר בקשרים.
-- הם נשמרים ב-gold_recruiters ולא ב-contacts, כדי שלא ייכנסו לפנייה הרחבה,
-- שמניחה דרגה ראשונה. כשהוא מאשר, מייל האישור מכניס אותו ל-contacts.

insert into companies (registry_id, name, company_key, source, region)
select 'manual-' || v.k, v.n, v.k, 'manual', 'gush_dan'
from (values
  ('OX Security', 'oxsecurity'), ('Seemplicity', 'seemplicity'), ('Cynomi', 'cynomi'),
  ('Hypernative', 'hypernative'), ('Blockaid', 'blockaid'), ('Cycode', 'cycode'),
  ('Oligo', 'oligo'), ('Komodor', 'komodor'), ('Atera', 'atera'), ('Zenity', 'zenity'),
  ('Native', 'native'), ('Cyera', 'cyera'), ('Aidoc', 'aidoc'), ('Helfy', 'helfy'),
  ('MIND', 'mind'), ('Jazz', 'jazz')
) as v(n, k)
where not exists (select 1 from companies c where c.company_key = v.k);

insert into gold_recruiters (company_id, full_name, headline, profile_url)
select (select id from companies where company_key = v.k order by first_seen_at limit 1),
       v.full_name, v.headline, v.url
from (values
  ('oxsecurity', 'Dikla Manzur', 'Talent Acquisition Manager at OX Security', 'https://www.linkedin.com/in/dikla-manzur-russo/'),
  ('seemplicity', 'Vered Shalev', 'VP People at Seemplicity', 'https://www.linkedin.com/in/veredshalev/'),
  ('cynomi', 'Shai Levy', 'Talent Acquisition | Cybersecurity at Cynomi', 'https://www.linkedin.com/in/shai-levy-0b54b9154/'),
  ('cynomi', 'Hadar Schechter-Basson', 'HR Manager at Cynomi', 'https://www.linkedin.com/in/hadar-schechter/'),
  ('hypernative', 'Yuval Shchori', 'Talent Acquisition & HR Growth at Hypernative', 'https://www.linkedin.com/in/yuval-shchori-8a195326b/'),
  ('hypernative', 'Tal Itzhaky', 'Talent Partner & HR at Hypernative', 'https://www.linkedin.com/in/tal-itzhaky/'),
  ('hypernative', 'Chen Granot', 'VP HR at Hypernative', 'https://www.linkedin.com/in/chen-granot-6a9183127/'),
  ('hypernative', 'Arbel Alon', 'HR Specialist at Hypernative', 'https://www.linkedin.com/in/arbel-alon-808803195/'),
  ('blockaid', 'Hodaya Herman', 'Senior Talent Acquisition Partner at Blockaid', 'https://www.linkedin.com/in/hodaya-herman-61b548174/'),
  ('cycode', 'Mor Hoffman', 'Senior Talent Acquisition Partner at Cycode', 'https://www.linkedin.com/in/morhoffman/'),
  ('cycode', 'Mor Rozenshtein', 'Head of Human Resources at Cycode', 'https://www.linkedin.com/in/mor-rozenshtein-2327a3160/'),
  ('oligo', 'Dorin Pollack', 'HRBP & Talent Acquisition at Oligo', 'https://www.linkedin.com/in/dorin-pollack-3363a1140/'),
  ('komodor', 'Yogev Goldis', 'Chief People Officer at Komodor', 'https://www.linkedin.com/in/yogevgoldis/'),
  ('komodor', 'Shahar Wainberg', 'HR Business Partner at Komodor', 'https://www.linkedin.com/in/shahar-wainberg-1818b5247/'),
  ('komodor', 'Nitzan Kalejman', 'HR Business Partner at Komodor', 'https://www.linkedin.com/in/nitzan-kalejman-35b299173/'),
  ('atera', 'Efrat G.', 'Talent Acquisition Specialist at Atera', 'https://www.linkedin.com/in/efrat-g-28284021a/'),
  ('atera', 'Yuval Goldenberg', 'HR Specialist at Atera', 'https://www.linkedin.com/in/yuval-goldenberg-b9b2a1223/'),
  ('zenity', 'Adi Shemesh Amikam', 'Head of Talent Acquisition at Zenity', 'https://www.linkedin.com/in/adi-shemesh-amikam-35b237167/'),
  ('native', 'Shani Egoz', 'VP HR at Native', 'https://www.linkedin.com/in/shani-egoz-41979983/'),
  ('cyera', 'Meirav Kalman', 'Technical Sourcer at Cyera', 'https://www.linkedin.com/in/meirav-kalman-190bab5b/'),
  ('aidoc', 'Lotem Aviv', 'Senior R&D Talent Partner at Aidoc', 'https://www.linkedin.com/in/lotem-aviv/'),
  ('helfy', 'Bella Bangayev', 'Head of Talent Acquisition at Helfy', 'https://www.linkedin.com/in/bellabangayev/'),
  ('mind', 'Lotan Kessel', 'Talent Acquisition Partner at MIND', 'https://www.linkedin.com/in/lotan-kessel-01954319b/'),
  ('jazz', 'Chen Shwartz', 'Talent Acquisition Partner at Jazz', 'https://www.linkedin.com/in/chen-shwartz-82b20944/')
) as v(k, full_name, headline, url)
where not exists (
  select 1 from contacts c
  where c.linkedin_url is not null and lower(c.linkedin_url) like '%' || lower(split_part(split_part(v.url, '/in/', 2), '/', 1)) || '%'
)
on conflict (company_id, profile_url) do nothing;

notify pgrst, 'reload schema';
