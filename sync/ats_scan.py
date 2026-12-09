"""Nightly ATS sweep: read the public job-board APIs (Greenhouse, Lever, Ashby, Workable) of the friends' companies.
No browser. A board is a complete list, so "no match" here is a real answer.
Run: python sync/ats_scan.py [discover_limit]
Companies without a known board are looked up (slug guesses, validated), at most `discover_limit` per night;
known boards are read every night. Results go to company_job_checks, same as the browser check."""
import json, os, re, sys, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gmail_sync import sql, q

FOREIGN = re.compile(r"\b(marketing|sales|revops|hr|human resources|people|finance|financial|accounting|accountant|legal|counsel|press|newsroom|partner|partners|partnership|partnerships|associate|recruiter|recruiting|talent|customer success|account executive|business development|procurement|security operations|soc analyst|enablement|academic|academy|student|educator|penetration|researcher|architect|intern|internship|engineer|developer|tester|analyst|specialist|expert|coordinator|administrator|designer|writer|scientist)\b", re.I)
STRONG = re.compile(r"\b(projects?|programs?|programme|delivery|release)\s+(manager|management|lead|director|head|leader)\b|\b(manager|director|head|lead|vp)\s+(of\s+)?(project|projects|program|programs|delivery|release|qa|quality|testing)\b|\bQA\s+(manager|director|lead|head|team|group)\b|\bquality\s+manager\b|\bquality assurance\s+(manager|director|lead|head)\b|\b(PMO|TPM)\b|technical program|מנהל[ת]?\s.{0,20}(פרויקט|תוכנית|תכנית|איכות|שחרור)|בדיקות תוכנה", re.I)
WEAK = re.compile(r"\b(project|projects|program|programme|delivery|release|pmo|qa|quality|testing|tpm)\b|פרויקט|תוכנית|תכנית|איכות|בדיקות|שחרור", re.I)
SENIOR = re.compile(r"\b(manager|lead|leader(?! in)|director|head|vp|principal)\b|מנהל", re.I)
ISRAEL = re.compile(r"israel|tel[ -]?aviv|herzliya|haifa|jerusalem|ramat|petah|petach|netanya|rehovot|ra'?anana|kfar|hod hasharon|rosh ha|yokneam|be'?er|holon|bnei|modi'?in|airport city|remote|hybrid|ישראל|תל אביב|הרצליה|חיפה|ירושלים", re.I)

def fit(t):
    if not t or FOREIGN.search(t): return None
    if STRONG.search(t): return "strong"
    return "maybe" if WEAK.search(t) and SENIOR.search(t) else None

def norm(s):
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())

def get(url):
    try:
        r = urllib.request.urlopen(urllib.request.Request(url, headers={"accept": "application/json", "user-agent": "Mozilla/5.0"}), timeout=15)
        return json.load(r)
    except urllib.error.HTTPError as e:
        return None if e.code in (404, 400, 410) else "err"
    except Exception:
        return "err"

def jobs_of(kind, slug):
    """[(title, url, location)] or None when there is no such board, 'err' on a network problem."""
    if kind == "greenhouse":
        d = get("https://boards-api.greenhouse.io/v1/boards/%s/jobs" % slug)
        if not isinstance(d, dict): return d
        return [(j.get("title"), j.get("absolute_url"), (j.get("location") or {}).get("name") or "") for j in d.get("jobs", [])]
    if kind == "lever":
        d = get("https://api.lever.co/v0/postings/%s?mode=json" % slug)
        if not isinstance(d, list): return d
        return [(j.get("text"), j.get("hostedUrl"), (j.get("categories") or {}).get("location") or "") for j in d]
    if kind == "ashby":
        d = get("https://api.ashbyhq.com/posting-api/job-board/%s" % slug)
        if not isinstance(d, dict): return d
        return [(j.get("title"), j.get("jobUrl"), j.get("location") or "") for j in d.get("jobs", [])]
    if kind == "workable":
        d = get("https://apply.workable.com/api/v1/widget/accounts/%s" % slug)
        if not isinstance(d, dict): return d
        return [(j.get("title"), j.get("url") or j.get("shortlink"), ", ".join(filter(None, [j.get("city"), j.get("country")]))) for j in d.get("jobs", [])]
    return None

def board_name(kind, slug):
    if kind == "greenhouse":
        d = get("https://boards-api.greenhouse.io/v1/boards/%s" % slug)
        return d.get("name") if isinstance(d, dict) else None
    if kind == "workable":
        d = get("https://apply.workable.com/api/v1/widget/accounts/%s" % slug)
        return d.get("name") if isinstance(d, dict) else None
    return None

def slugs(name):
    base = re.sub(r"\b(ltd|inc|llc|corp|corporation|technologies|technology|systems|software|group|global|israel|labs|ai)\b\.?", " ", name, flags=re.I)
    words = re.findall(r"[a-z0-9]+", base.lower()) or re.findall(r"[a-z0-9]+", name.lower())
    out = []
    for s in ("".join(words), "-".join(words), "".join(re.findall(r"[a-z0-9]+", name.lower())), words[0] if len(words) > 1 else None):
        if s and len(s) > 2 and s not in out: out.append(s)
    return out[:3]

def discover(company):
    """Find (kind, slug, how verified) for a company, or None. A guess counts only if the board's own name matches,
    or (Lever/Ashby, which carry no name) the slug equals the company name exactly."""
    n = norm(company)
    for s in slugs(company):
        for kind in ("greenhouse", "workable"):
            nm = board_name(kind, s)
            if nm and (norm(nm) == n or norm(nm).startswith(n) or n.startswith(norm(nm))):
                return kind, s, "name"
        if norm(s) == n:
            for kind in ("lever", "ashby"):
                r = jobs_of(kind, s)
                if isinstance(r, list) and r: return kind, s, "slug"
    return None

def rows(res):
    return res if isinstance(res, list) else res.get("result", res.get("rows", []))

LIST = """
with f as (
  select coalesce(a.company_key, k.company_key) ck, max(k.company) name,
         count(*) filter (where k.contacted_at is null) unsent,
         count(*) filter (where k.contacted_at is not null) sent
  from contacts k left join company_aliases a on a.alias_key = k.company_key
  where (k.source is null or k.source in ('linkedin_invite','manual') or k.invite_accepted_at is not null)
    and k.company_key is not null and k.friends_hidden_at is null
  group by 1)
select f.ck, coalesce(c.name, f.name) company, t.kind, t.slug
from f left join companies c on c.company_key = f.ck
left join company_ats t on t.company_key = f.ck
left join company_job_checks j on j.company_key = f.ck
where f.unsent > 0 and f.sent = 0 and j.dismissed_at is null and f.name is not null
"""

def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else 400
    todo = rows(sql(LIST))
    known = [r for r in todo if r.get("kind")]
    new = [r for r in todo if not r.get("kind")][:limit]
    print("companies", len(todo), "known boards", len(known), "to discover", len(new))
    with ThreadPoolExecutor(16) as ex:
        found = list(ex.map(lambda r: discover(r["company"]), new))
    adds = [(r, d) for r, d in zip(new, found) if d]
    for i in range(0, len(adds), 20):
        sql("insert into company_ats (company_key, company, kind, slug, verified) values " +
            ",".join("(%s,%s,%s,%s,%s)" % (q(r["ck"]), q(r["company"]), q(d[0]), q(d[1]), q(d[2])) for r, d in adds[i:i + 20]) +
            " on conflict (company_key) do nothing")
    print("new boards", len(adds))
    boards = [(r["ck"], r["company"], r["kind"], r["slug"]) for r in known] + [(r["ck"], r["company"], d[0], d[1]) for r, d in adds]
    def scan(b):
        return b, jobs_of(b[2], b[3])
    with ThreadPoolExecutor(16) as ex:
        res = list(ex.map(scan, boards))
    out, nfound, nnone = [], 0, 0
    for (ck, company, kind, slug), jobs in res:
        if not isinstance(jobs, list): continue
        hits, seen = [], set()
        for t, u, loc in jobs:
            f = fit(t)
            if not f or (loc and not ISRAEL.search(loc)): continue
            if u in seen: continue
            seen.add(u); hits.append({"title": t, "url": u or "", "source": kind, "fit": f})
        hits.sort(key=lambda x: x["fit"] != "strong")
        status = "found" if hits else "none"
        nfound += bool(hits); nnone += not hits
        out.append((ck, company, status, hits[:15], "api %s/%s: %d משרות" % (kind, slug, len(jobs))))
    for i in range(0, len(out), 20):
        sql("insert into company_job_checks (company_key, company, status, jobs, note, requested_at, checked_at) values " +
            ",".join("(%s,%s,%s,%s::jsonb,%s, now(), now())" % (q(c), q(n), q(s), q(json.dumps(j, ensure_ascii=False)), q(note)) for c, n, s, j, note in out[i:i + 20]) +
            " on conflict (company_key) do update set company=excluded.company, status=excluded.status, jobs=excluded.jobs, note=excluded.note, checked_at=now()")
    print("written", len(out), "found", nfound, "none", nnone)

if __name__ == "__main__":
    main()
