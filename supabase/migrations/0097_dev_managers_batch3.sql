-- מנהלי פיתוח בדרגה שנייה, מנה שלישית. אותם כללים כמו 0095.
insert into gold_recruiters (company_id, full_name, headline, profile_url)
select (select id from companies where company_key = v.k order by first_seen_at limit 1),
       v.full_name, v.headline, v.url
from (values
  ('lightico', 'Justin Josh', 'CTO and Co Founder at Lightico', 'https://www.linkedin.com/in/justinjosh/'),
  ('lightico', 'Sagi Shmueli', 'Director of Engineering at Lightico', 'https://www.linkedin.com/in/sagishmueli/'),
  ('lightico', 'Liran Asulin', 'VP Engineering at Lightico', 'https://www.linkedin.com/in/liran-asulin-666a4192/'),
  ('anzuio', 'Dotan Tevet', 'Director of Engineering at Anzu.io', 'https://www.linkedin.com/in/dotantevet/'),
  ('wenrix', 'Armon Avrahamy', 'Co-Founder and CTO at Wenrix', 'https://www.linkedin.com/in/armon-avrahamy-93b184105/'),
  ('wenrix', 'Tomer Habusha', 'Engineering Manager at Wenrix', 'https://www.linkedin.com/in/tomer-habusha/'),
  ('wenrix', 'Yuval Pruss', 'Engineering Manager at Wenrix', 'https://www.linkedin.com/in/yuval-pruss/'),
  ('wenrix', 'Gabi Haimov', 'VP Engineering at Wenrix', 'https://www.linkedin.com/in/gabi-haimov-41a63549/')
) as v(k, full_name, headline, url)
where exists (select 1 from companies c where c.company_key = v.k)
on conflict do nothing;
notify pgrst, 'reload schema';
