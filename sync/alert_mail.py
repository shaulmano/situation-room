"""משרות מהתראות המייל של Indeed ולינקדאין, אל אותו צינור של seo_jobs.

9.12.2026. Indeed חוסם את הראנר, ולכן ההתראה שהוא שולח לשאול היא הדרך היחידה להגיע אליו.
לינקדאין נסרק ממילא, ולכן משרה שכבר ב-jobs (לפי המזהה בסוף הכתובת) מדולגת.
אותו סינון כותרות כמו בבדיקת המשרה בחברות החברים: ניהול בלבד, בלי הנדסה ובלי חו"ל.

    python sync/alert_mail.py [days] > /tmp/alerts.json
    python sync/seo_jobs.py "$(cat /tmp/alerts.json)"
"""
import email, imaplib, json, re, sys, os
from email.header import decode_header, make_header
from datetime import date, timedelta
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gmail_sync import creds, sql, body_of

FOREIGN = re.compile(r"\b(marketing|sales|revops|hr|human resources|people|finance|financial|accounting|legal|counsel|press|partner|partners|associate|recruiter|recruiting|talent|customer success|account executive|business development|procurement|security operations|enablement|academic|student|educator|penetration|researcher|architect|intern|engineer|developer|tester|analyst|specialist|expert|coordinator|administrator|designer|scientist|mechanical|electrical|civil|construction|hvac|instrumentation)\b|מכשור|בנייה|חשמל|אדריכל", re.I)
STRONG = re.compile(r"\b(projects?|programs?|programme|delivery|release)\s+(manager|management|lead|director|head|leader)\b|\b(manager|director|head|lead|vp)\s+(of\s+)?(project|projects|program|programs|delivery|release|qa|quality|testing)\b|\bQA\s+(manager|director|lead|head|team|group)\b|\bquality\s+manager\b|\bquality assurance\s+(manager|director|lead|head)\b|\b(PMO|TPM)\b|technical program|מנהל[ת]?[/.\w]*\s.{0,20}(פרויקט|תוכנית|תכנית|איכות|שחרור)|בדיקות תוכנה", re.I)
WEAK = re.compile(r"\b(project|projects|program|programme|delivery|release|pmo|qa|quality|testing|tpm)\b|פרויקט|תוכנית|תכנית|איכות|בדיקות|שחרור", re.I)
SENIOR = re.compile(r"\b(manager|lead|leader(?! in)|director|head|vp|principal)\b|מנהל", re.I)

def fits(t):
    return bool(t) and not FOREIGN.search(t) and bool(STRONG.search(t) or (WEAK.search(t) and SENIOR.search(t)))

def text_of(msg):
    return body_of(msg)

def parse_indeed(text):
    out = []
    # בלוק: כותרת, "חברה - מיקום", תקציר, "N days ago", כתובת
    for m in re.finditer(r"\n([^\n]{4,140})\n([^\n]{2,80}) - ([^\n]{2,80})\n[^\n]*\n[^\n]*ago\n(https://il\.indeed\.com/rc/clk/dl\?jk=([0-9a-f]+)[^\s]*)", text):
        title, company, loc, _, jk = m.groups()
        out.append({"title": title.strip(), "company": company.strip(), "location": loc.strip(),
                    "url": "https://il.indeed.com/viewjob?jk=" + jk, "source": "Indeed (התראה)"})
    return out

def parse_linkedin(text):
    out = []
    for block in text.split("---------------------------------------------------------"):
        m = re.search(r"View job: https://www\.linkedin\.com/comm/jobs/view/(\d+)", block)
        if not m: continue
        lines = [l.strip() for l in block[:m.start()].split("\n") if l.strip()]
        lines = [l for l in lines if not re.match(r"(Your job alert|\d+ new jobs?)", l)]
        lines = [l for l in lines if not re.match(r"(See all jobs|Unsubscribe|You are receiving|This email)", l)]
        if len(lines) < 3 or lines[0].lower().startswith(('see all', 'http')): continue
        out.append({"title": lines[0], "company": lines[1], "location": lines[2],
                    "url": "https://www.linkedin.com/jobs/view/" + m.group(1), "source": "LinkedIn (התראה)", "_id": m.group(1)})
    return out

def main():
    days = int(sys.argv[1]) if len(sys.argv) > 1 else 3
    addr, pw = creds()
    M = imaplib.IMAP4_SSL("imap.gmail.com")
    M.login(addr, pw.replace(" ", ""))
    M.select('"[Gmail]/All Mail"', readonly=True)
    since = (date.today() - timedelta(days=days)).strftime("%d-%b-%Y")
    rows = []
    for sender, parse in (("jobalert.indeed.com", parse_indeed), ("jobalerts-noreply@linkedin.com", parse_linkedin), ("jobs-noreply@linkedin.com", parse_linkedin)):
        typ, data = M.search(None, '(FROM "%s" SINCE %s)' % (sender, since))
        ids = data[0].split()
        n0 = len(rows)
        for i in ids:
            typ, d = M.fetch(i, "(RFC822)")
            msg = email.message_from_bytes(d[0][1])
            rows += parse(text_of(msg))
        print("%s: %d mails, %d cards" % (sender, len(ids), len(rows) - n0), file=sys.stderr)
    known = set()
    li = [r["_id"] for r in rows if r.get("_id")]
    if li:
        res = sql("select url from jobs where source ilike 'linkedin%' and first_seen > now() - interval '30 days'")
        res = res if isinstance(res, list) else res.get("result", res.get("rows", []))
        for r in res:
            m = re.search(r"(\d{8,})\s*$", (r["url"] or "").split("?")[0])
            if m: known.add(m.group(1))
    seen, out, drop = set(), [], {"title": 0, "known": 0}
    for r in rows:
        if r["url"] in seen: continue
        seen.add(r["url"])
        if not fits(r["title"]): drop["title"] += 1; continue
        if r.get("_id") in known: drop["known"] += 1; continue
        r.pop("_id", None); r["found_for"] = "התראת מייל"
        out.append(r)
    print("cards %d unique %d, dropped by title %d, already scanned %d, kept %d" % (len(rows), len(seen), drop["title"], drop["known"], len(out)), file=sys.stderr)
    print(json.dumps(out, ensure_ascii=False))

if __name__ == "__main__":
    main()
