-- מנהלי פיתוח בדרגה שנייה, מנה רביעית. אותם כללים כמו 0095.
insert into gold_recruiters (company_id, full_name, headline, profile_url)
select (select id from companies where company_key = v.k order by first_seen_at limit 1),
       v.full_name, v.headline, v.url
from (values
  ('nucleai', 'Lotan Chorev', 'Co-Founder and VP R&D at Nucleai', 'https://www.linkedin.com/in/lotan-chorev/'),
  ('nucleai', 'Elad Amsalem', 'VP R&D at Nucleai', 'https://www.linkedin.com/in/elad-amsalem-854483106/'),
  ('cytoreason', 'Amihay Gonen', 'Director of Engineering at CytoReason', 'https://www.linkedin.com/in/agonen/'),
  ('cytoreason', 'Haniel Ilouz', 'Chief R&D Officer at CytoReason', 'https://www.linkedin.com/in/haniel-ilouz-30326b1/'),
  ('cytoreason', 'Yoav Aharoni', 'VP Technology Architecture at CytoReason', 'https://www.linkedin.com/in/yoavaharoni/'),
  ('silentium', 'Alon Fleischer', 'Head of R&D at Silentium', 'https://www.linkedin.com/in/alon-fleischer-1b608a1b/'),
  ('friendlytechnologies', 'Vladimir Litman', 'VP R&D at Friendly Technologies', 'https://www.linkedin.com/in/litmanv/'),
  ('inango', 'Boris Shehter', 'CTO at Inango', 'https://www.linkedin.com/in/borisshehter/'),
  ('vhive', 'Tomer Daniel', 'Co-founder & CTO at vHive', 'https://www.linkedin.com/in/tomerdaniel/'),
  ('vhive', 'Amir Shenhav', 'VP R&D at vHive', 'https://www.linkedin.com/in/amirshenhav/'),
  ('percepto', 'Udi Zohar', 'CPO at Percepto, leading Product, R&D, Operations', 'https://www.linkedin.com/in/udi-zohar-b1635a31/')
) as v(k, full_name, headline, url)
where exists (select 1 from companies c where c.company_key = v.k)
on conflict do nothing;
notify pgrst, 'reload schema';
