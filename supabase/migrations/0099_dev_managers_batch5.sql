-- מנהלי פיתוח בדרגה שנייה, מנה חמישית. אותם כללים כמו 0095.
insert into gold_recruiters (company_id, full_name, headline, profile_url)
select (select id from companies where company_key = v.k order by first_seen_at limit 1),
       v.full_name, v.headline, v.url
from (values
  ('vayyar', 'Naftali Chayat', 'CTO at Vayyar Ltd.', 'https://www.linkedin.com/in/naftali-chayat-58549154/'),
  ('vayyar', 'Mark Popov', 'CTO, Vayyar Imaging', 'https://www.linkedin.com/in/mark-popov-92759b77/'),
  ('radwin', 'Ron Kapon', 'CTO at RADWIN', 'https://www.linkedin.com/in/ron-kapon-a5a9064/'),
  ('arbe', 'Noam Arkind', 'CTO & Co-Founder at Arbe', 'https://www.linkedin.com/in/noam-arkind-38100952/'),
  ('nextsilicon', 'Lior Amar', 'Head of SDK group at NextSilicon', 'https://www.linkedin.com/in/lior-amar-bb560b3/'),
  ('nextsilicon', 'Raya Twersky', 'AI HW & SW Engineering Manager at NextSilicon', 'https://www.linkedin.com/in/raya-twersky/'),
  ('nextsilicon', 'Eyal Nagar', 'Co-Founder & EVP Research and Development at NextSilicon', 'https://www.linkedin.com/in/eyalnagar/'),
  ('beehero', 'Yuval Regev', 'CTO & Co-Founder at BeeHero', 'https://www.linkedin.com/in/yuval-regev-beehero/'),
  ('dragontailsystems', 'David Kotin', 'CTO - VP R&D at Dragontail Systems', 'https://www.linkedin.com/in/davidkotin/'),
  ('dragontailsystems', 'Haim Lazarov', 'Head Of Engineering at Dragontail Systems', 'https://www.linkedin.com/in/haim-lazarov/'),
  ('4manalytics', 'Aran Pauker', 'VP R&D at 4M Analytics', 'https://www.linkedin.com/in/aran-pauker-8998987b/')
) as v(k, full_name, headline, url)
where exists (select 1 from companies c where c.company_key = v.k)
on conflict do nothing;
notify pgrst, 'reload schema';
