-- מנהלי פיתוח בדרגה שנייה, מנה שנייה. אותם כללים כמו 0095 (ארבעה שדות, כותרת שנוקבת בחברה ובתפקיד פיתוח ניהולי כרגע).
insert into gold_recruiters (company_id, full_name, headline, profile_url)
select (select id from companies where company_key = v.k order by first_seen_at limit 1),
       v.full_name, v.headline, v.url
from (values
  ('faye', 'Gal Levy', 'VP R&D at Faye', 'https://www.linkedin.com/in/gallevy1/'),
  ('faye', 'Amit Alon', 'Head of Artificial Intelligence at Faye', 'https://www.linkedin.com/in/amit-alon-91aa4236/'),
  ('faye', 'Daniel G.', 'Co-Founder and CTO at Faye', 'https://www.linkedin.com/in/traveldan/'),
  ('hyperguest', 'Shahar Ben Yitzhak', 'CTO at HyperGuest', 'https://www.linkedin.com/in/shahar-ben-yitzhak-8b4a90169/'),
  ('intango', 'Sharon Mashal', 'VP of R&D at Intango', 'https://www.linkedin.com/in/sharon-mashal-60098767/'),
  ('intango', 'Yossi Wasserman', 'Head of R&D at Intango', 'https://www.linkedin.com/in/yossi-wasserman/'),
  ('locusview', 'Michael Levi', 'CTO at Locusview', 'https://www.linkedin.com/in/michael-levi-il/'),
  ('locusview', 'Matan David', 'Director of R&D at Locusview', 'https://www.linkedin.com/in/matan-david-57687647/'),
  ('mixtiles', 'Michael Katz', 'Head of Engineering at Mixtiles', 'https://www.linkedin.com/in/mikeykatz/'),
  ('mixtiles', 'Niv Sluzki', 'VP R&D at Mixtiles', 'https://www.linkedin.com/in/niv-sluzki/'),
  ('mixtiles', 'Chen Cozocaru', 'Engineering Manager Infrastructure at Mixtiles', 'https://www.linkedin.com/in/chen-cozocaru-a3821ab7/'),
  ('tomorrowio', 'Zeev Blumentzvaig', 'VP of Engineering & AI at Tomorrow.io', 'https://www.linkedin.com/in/zeevblumentzvaig/'),
  ('tomorrowio', 'Amir Barkai', 'VP of Engineering at Tomorrow.io', 'https://www.linkedin.com/in/amirbarkai/'),
  ('viber', 'Peleg Bahar', 'VP of Engineering at Rakuten Viber', 'https://www.linkedin.com/in/pelegbahar/'),
  ('viber', 'Liad Shnell', 'CTO | CISO at Rakuten Viber', 'https://www.linkedin.com/in/liad-shnell/'),
  ('viber', 'Liron Yosef', 'R&D Director at Rakuten Viber', 'https://www.linkedin.com/in/lironyosef/'),
  ('viber', 'Ilan Meron', 'R&D Director at Viber', 'https://www.linkedin.com/in/ilan-meron-1269b8/'),
  ('youappi', 'Guy Bashan', 'VP Engineering at YouAppi', 'https://www.linkedin.com/in/guy-bashan-7714951/')
) as v(k, full_name, headline, url)
where exists (select 1 from companies c where c.company_key = v.k)
on conflict do nothing;
notify pgrst, 'reload schema';
