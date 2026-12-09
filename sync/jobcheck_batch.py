"""Nightly job check: pick the friends' companies whose last check is oldest, and write results.
Run: python sync/jobcheck_batch.py pick <out.json> [limit]
     python sync/jobcheck_batch.py write <results.json>
Companies with no site or careers URL are written once as 'unread', so they go to the back of the queue
instead of being picked every night."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gmail_sync import sql, q

PICK = """
with f as (
  select coalesce(a.company_key, k.company_key) ck,
         count(*) filter (where k.contacted_at is null) unsent,
         count(*) filter (where k.contacted_at is not null) sent
  from contacts k left join company_aliases a on a.alias_key = k.company_key
  where (k.source is null or k.source in ('linkedin_invite','manual') or k.invite_accepted_at is not null)
    and k.company_key is not null and k.friends_hidden_at is null
  group by 1)
select c.company_key, c.name, c.careers_url, c.website
from f join companies c on c.company_key = f.ck
left join company_job_checks j on j.company_key = c.company_key
left join company_ats t on t.company_key = c.company_key
where t.company_key is null and f.unsent > 0 and f.sent = 0 and j.dismissed_at is null
order by case when j.checked_at is null then 0 else 1 end,
  case c.category when 'Cybersecurity' then 0 when 'Cloud Computing' then 1 when 'Productivity' then 1
                  when 'AI/ML' then 2 when 'Fintech' then 2 else 3 end,
  f.unsent desc, j.checked_at asc nulls first, c.company_key
limit %d
"""

def rows(res):
    return res if isinstance(res, list) else res.get("result", res.get("rows", []))

def pick(out, limit):
    todo, nourl = [], []
    for r in rows(sql(PICK % limit)):
        urls = []
        if r.get("careers_url"):
            urls.append(r["careers_url"])
        w = (r.get("website") or "").strip()
        if w:
            base = (w if w.startswith("http") else "https://" + w).rstrip("/")
            urls += [base + "/careers", base + "/jobs"]
        item = {"key": r["company_key"], "company": r["name"], "urls": urls}
        (todo if urls else nourl).append(item)
    if nourl:
        vals = ",".join("(%s,%s,'unread','[]'::jsonb,'no site or careers url in registry', now(), now())" % (q(i["key"]), q(i["company"])) for i in nourl)
        sql("insert into company_job_checks (company_key, company, status, jobs, note, requested_at, checked_at) values " + vals +
            " on conflict (company_key) do update set status='unread', note=excluded.note, checked_at=now()")
    json.dump(todo, open(out, "w", encoding="utf-8"), ensure_ascii=False)
    print("to check", len(todo), "no url", len(nourl))

def write(path):
    try:
        res = json.load(open(path, encoding="utf-8"))
    except Exception as e:
        print("no results:", e); return
    for i in range(0, len(res), 20):
        vals = ",".join("(%s,%s,%s,%s::jsonb,%s, now(), now())" % (q(r["key"]), q(r["company"]), q(r["status"]),
                        q(json.dumps(r["jobs"], ensure_ascii=False)), q(r.get("note"))) for r in res[i:i + 20])
        sql("insert into company_job_checks (company_key, company, status, jobs, note, requested_at, checked_at) values " + vals +
            " on conflict (company_key) do update set company=excluded.company, status=excluded.status, "
            "jobs=excluded.jobs, note=excluded.note, checked_at=now()")
    print("written", len(res))

if __name__ == "__main__":
    if sys.argv[1] == "pick":
        pick(sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 120)
    else:
        write(sys.argv[2])
