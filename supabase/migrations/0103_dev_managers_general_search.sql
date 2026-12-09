-- מנהלי פיתוח בדרגה שנייה מחיפוש כללי בלינקדאין (9.12.2026), לפי בקשת שאול: "חיפוש כללי על מנהלי פיתוח ואני אבחר למי לשלוח".
-- חיפוש: דרגה שנייה בישראל, תפקיד פיתוח ניהולי עם סייבר, SaaS או אבטחה. נכנס רק מי שהכותרת נוקבת בחברה ובתפקיד.
-- החברה מוצלבת לפי שם מנורמל מול companies. מי שהחברה שלו אינה במאגר לא נכנס (company_id חובה), והשאילתה בסוף מדווחת עליהם.
insert into gold_recruiters (company_id, full_name, headline, profile_url)
select c.id, v.full_name, v.headline, v.url
from (values
  ('COMMUNi','Asaf Mizrachi','VP R&D @ COMMUNi','https://www.linkedin.com/in/asaf-mizrachi/'),
  ('Sinova Development','Illia Plotkin','VP of R&D at Sinova Development','https://www.linkedin.com/in/illia-plotkin/'),
  ('Dropit','Nir Nahum','VP R&D at Dropit','https://www.linkedin.com/in/nir-nahum-55b915124/'),
  ('Novee Security','Niko Burger','VP R&D at Novee Security','https://www.linkedin.com/in/niko-burger-8ab42239a/'),
  ('Ontopo','Shahar Levi','VP of Engineering at Ontopo','https://www.linkedin.com/in/shahar-levi-1413bba4/'),
  ('Aerodrome Group','Avi Elraz','Vice President of Engineering at Aerodrome Group','https://www.linkedin.com/in/avi-elraz-828631298/'),
  ('Paragon Cyber','Tal Ulman','VP R&D at Paragon Cyber','https://www.linkedin.com/in/tal-ulman-3b7755345/'),
  ('R-MOR','Harel Borovik','CTO & VP Cyber Defense at R-MOR','https://www.linkedin.com/in/harel-borovik-80103624/'),
  ('WithWings','Matan M.','VP R&D @ WithWings.ai','https://www.linkedin.com/in/matan-m-1b3095142/'),
  ('LogOn Software','Irina Zabelyshinsky','VP R&D and CISO at LogOn Software ltd','https://www.linkedin.com/in/irina-zabelyshinsky-3b11453/'),
  ('Tondo Smart','Tomer Efrati','VP R&D at Tondo Smart','https://www.linkedin.com/in/tomer-efrati/'),
  ('Hitechzone','Mor Yegerman','VP R&D at Hitechzone','https://www.linkedin.com/in/mor-yegerman-5605791/'),
  ('Rapyd','Yaniv Danon','VP R&D at Rapyd','https://www.linkedin.com/in/yaniv-danon-5054b58/'),
  ('env zero','Yaron Yarimi','VP R&D @ env zero','https://www.linkedin.com/in/yaronyarimi/'),
  ('LevelBlue','Ortal Keizman','VP R&D at LevelBlue','https://www.linkedin.com/in/ortal-keizman/'),
  ('Ballerine','Jonathan Shemer','VP R&D @ Ballerine','https://www.linkedin.com/in/jonathan-shemer/'),
  ('Entro Security','Tal Leibovich','VP R&D @ Entro Security','https://www.linkedin.com/in/tal-leibovich-857bb790/'),
  ('Diversion','Meital Gelbort','VP R&D at Diversion','https://www.linkedin.com/in/meital-gelbort/'),
  ('Imagestore','Elad Zarafi','VP R&D at Imagestore','https://www.linkedin.com/in/elad-zarafi/'),
  ('Cyngular Security','Amir Skouri','VP R&D at Cyngular Security','https://www.linkedin.com/in/amir-skouri-50b78a155/'),
  ('Rein','Roy Cagan','VP R&D at Rein','https://www.linkedin.com/in/roy-cagan/'),
  ('Olive','Vova Alterman','VP R&D at Olive','https://www.linkedin.com/in/vova-alterman/'),
  ('Sepio','Gilad Apelstein','VP R&D @ Sepio','https://www.linkedin.com/in/gilad-apelstein/'),
  ('Top Group','Dor Ramati','VP of R&D & CTO at Top Group','https://www.linkedin.com/in/dor-ramati-438b7a1/'),
  ('Panorays','Guy Rozenwald','VP R&D at Panorays','https://www.linkedin.com/in/guy-rozenwald/'),
  ('Facetrom','Ronen Zagron','VP R&D at Facetrom','https://www.linkedin.com/in/ronen-zagron-a8a853/'),
  ('ZuzAI','Alexander M.','Director of Engineering at ZuzAI','https://www.linkedin.com/in/alexander-m-26183b77/'),
  ('PayZen','Nir Ness','Director of Engineering at PayZen','https://www.linkedin.com/in/nir-ness-7978258/'),
  ('PerfectScale','Idan Gazit','Director Of Engineering at PerfectScale','https://www.linkedin.com/in/idan-gazit-76620212a/'),
  ('Palo Alto Networks','Udi Dagan','Engineering Director @ Palo Alto Networks','https://www.linkedin.com/in/udidagan/'),
  ('OHM Power Solutions','Sergey Kapelushnik','Director of Engineering at OHM Power Solutions','https://www.linkedin.com/in/k-sergey/')
) as v(co, full_name, headline, url)
join lateral (select id from companies
  where company_key = lower(regexp_replace(v.co, '[^A-Za-z0-9]', '', 'g'))
     or company_key = lower(regexp_replace(split_part(v.co, ' ', 1), '[^A-Za-z0-9]', '', 'g'))
  order by (company_key = lower(regexp_replace(v.co, '[^A-Za-z0-9]', '', 'g'))) desc, first_seen_at limit 1) c on true
where not exists (select 1 from gold_recruiters g where g.profile_url = v.url)
on conflict do nothing;
notify pgrst, 'reload schema';
