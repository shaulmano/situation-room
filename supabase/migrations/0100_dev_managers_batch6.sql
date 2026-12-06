-- מנהלי פיתוח בדרגה שנייה, מנה שישית. אותם כללים כמו 0095.
insert into gold_recruiters (company_id, full_name, headline, profile_url)
select (select id from companies where company_key = v.k order by first_seen_at limit 1),
       v.full_name, v.headline, v.url
from (values
  ('foresight', 'Levy Zruya', 'CTO at Foresight Automotive', 'https://www.linkedin.com/in/levy-zruya-58868225/'),
  ('lumus', 'Yochay Danziger', 'CTO at Lumus Ltd.', 'https://www.linkedin.com/in/yochay-danziger-a4346772/'),
  ('lumus', 'Aviv Frommer', 'VP R&D at Lumus Ltd', 'https://www.linkedin.com/in/aviv-frommer-0b56642b/'),
  ('lumus', 'Avi Shoshan', 'Engineering Manager at Lumus', 'https://www.linkedin.com/in/avi-shoshan-785907b/'),
  ('railvision', 'Amit Klir', 'VP R&D at Rail Vision Ltd', 'https://www.linkedin.com/in/amit-klir-a330513/')
) as v(k, full_name, headline, url)
where exists (select 1 from companies c where c.company_key = v.k)
on conflict do nothing;
notify pgrst, 'reload schema';
