-- מנהלי פיתוח מחיפוש כללי בלינקדאין, מנה תשיעית (9.12.2026). אותם כללים כמו 0103. התאמה לפי מפתח מדויק בלבד.
insert into companies (registry_id, name, company_key, source)
select 'linkedin:'||k, n, k, 'linkedin'
from (select n, lower(regexp_replace(n,'[^A-Za-z0-9]','','g')) k from unnest(array['YouCC Technologies','Cyber 2.0','Dreeze','ULTRA-RED','Tenable','HoneyBook','Artlist','Intango','Beluga Health','Reflectiz','Surf Security']) n) x
where not exists (select 1 from companies c where c.company_key = x.k)
on conflict (registry_id) do nothing;
insert into gold_recruiters (company_id, full_name, headline, profile_url)
select c.id, v.full_name, v.headline, v.url
from (values
  ('YouCC Technologies','Tohar Gueta','CTO at YouCC Technologies Ltd','https://www.linkedin.com/in/tohar-gueta-4a6932226/'),
  ('Cyber 2.0','Erez Kaplan','CTO at Cyber 2.0','https://www.linkedin.com/in/erez-kaplan-7744b430/'),
  ('Dreeze','Doron Mayer','Vice President of Engineering at Dreeze','https://www.linkedin.com/in/doronmayer/'),
  ('ULTRA-RED','Nimrod Simkin','VP of Engineering at ULTRA-RED','https://www.linkedin.com/in/nimrod-simkin-4629595/'),
  ('Tenable','Roy Horev','VP Engineering at Tenable','https://www.linkedin.com/in/roy-horev-63232630/'),
  ('HoneyBook','Gal Bar','VP Engineering @ HoneyBook','https://www.linkedin.com/in/bargal/'),
  ('Artlist','Vili Medina','Head of R&D at Artlist.io','https://www.linkedin.com/in/vili-medina-866a61165/'),
  ('Intango','Yossi Wasserman','Head of R&D at Intango','https://www.linkedin.com/in/yossi-wasserman/'),
  ('Beluga Health','Shlomo Schwarcz','VP R&D at Beluga Health','https://www.linkedin.com/in/shlomoschwarcz/'),
  ('Reflectiz','Elan Hershcovitz','VP R&D @ Reflectiz','https://www.linkedin.com/in/elan-hershcovitz/'),
  ('Surf Security','Danny Shaul','VP R&D at Surf Security','https://www.linkedin.com/in/danny-shaul-1539709/')
) as v(co, full_name, headline, url)
join lateral (select id from companies where company_key = lower(regexp_replace(v.co,'[^A-Za-z0-9]','','g')) order by first_seen_at limit 1) c on true
where not exists (select 1 from gold_recruiters g where g.profile_url = v.url)
on conflict do nothing;
notify pgrst, 'reload schema';
