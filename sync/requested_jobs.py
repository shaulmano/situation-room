"""משרות פתוחות בחברות של מגייסות שביקשו מהן חברות.

29.11.2026. שאול: "כל יום אני מבקש חברות ממגייסות. תעבור על החברה של כל
מגייסת, ותחפש משרות אצלם באתר הבית או דרך לינקדאין. תתייג: נמצאה על ידי
בקשת חברות."

    python sync/requested_jobs.py [ימים אחורה, ברירת מחדל 2]

stdout הוא JSON נקי לצינור אל `seo_jobs.py`, והאבחון ל-stderr. כל שורה
נושאת `via_request`, ו-seo_jobs כותב אותה בלי להדליק את דגל הרדאר.

**מקורות לכל חברה, לפי הסדר:** לוח מערכת גיוס ידוע (`company_ats`), ניחוש
טוקן ב-Greenhouse, Lever, Ashby ו-SmartRecruiters, ודף הקריירה של החברה
(Comeet או Greenhouse מוטמע). **לינקדאין עדיין לא מכוסה**: אין דרך מאומתת
לחפש בו לפי חברה, והדוח אומר מי נשארה בלי אף מקור.
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cv_requests import sql                                  # noqa: E402
from boards import (fetch, comeet_positions, greenhouse_positions, role_of,   # noqa: E402
                    in_israel, comeet_job_url)
from ats_discover import PLATFORMS, slugs                    # noqa: E402
from ats_read import rows_for                                # noqa: E402


def say(*a):
    print(*a, file=sys.stderr)


def board_rows(c):
    """(title, url, location, source) מכל מקור שנמצא לחברה, ועוד תיאור של מה נוסה."""
    out, tried = [], []
    # 1. לוח שכבר גילינו
    known = sql("select platform, token from company_ats where company_id = '%s' "
                "and il_postings > 0" % c['id']) or []
    for k in known:
        try:
            for t, u, loc in rows_for(k['platform'], k['token']):
                out.append((t, u, loc, k['platform'].capitalize()))
            tried.append(k['platform'])
        except Exception as e:
            say('    %s/%s failed: %s' % (k['platform'], k['token'], e))
    # 2. ניחוש טוקן, רק אם אין לוח ידוע
    if not known:
        for tok in slugs(c['name'], c.get('website')):
            for pf, fn in PLATFORMS:
                try:
                    total, il = fn(tok)
                except Exception:
                    continue
                if total and il:
                    try:
                        for t, u, loc in rows_for(pf, tok):
                            out.append((t, u, loc, pf.capitalize()))
                        tried.append('%s:%s' % (pf, tok))
                    except Exception:
                        pass
    # 3. דף הקריירה של החברה
    if not out and c.get('careers_url'):
        try:
            code, html = fetch(c['careers_url'])
            if code == 200:
                m = re.search(r'https://www\.comeet\.com/jobs/[^/"\']+/[0-9A-Fa-f.]+', html)
                if m:
                    board = m.group(0)
                    code2, html2 = fetch(board)
                    pos = comeet_positions(html2) if code2 == 200 else []
                    for p in pos:
                        out.append((p['title'], p['url'] or comeet_job_url(board, p['title'], p['uid']),
                                    p['location'], 'Comeet'))
                    tried.append('comeet')
                else:
                    pos = comeet_positions(html) or greenhouse_positions(html)
                    for p in pos:
                        out.append((p['title'], p['url'] or p['uid'], p['location'], 'Careers'))
                    tried.append('careers page (%d positions)' % len(pos))
            else:
                tried.append('careers page HTTP %s' % code)
        except Exception as e:
            tried.append('careers page failed: %s' % e)
    return out, tried


def main():
    days = int(sys.argv[1]) if len(sys.argv) > 1 else 2
    comps = sql(
        "select distinct c.id, c.name, c.website, c.careers_url from gold_recruiters g "
        "join companies c on c.id = g.company_id "
        "where g.contacted_at >= now() - interval '%d days' order by c.name" % days) or []
    say('companies asked in the last %d day(s): %d' % (days, len(comps)))
    found, none = [], []
    for c in comps:
        rows, tried = board_rows(c)
        kept = 0
        seen = set()
        for t, u, loc, src in rows:
            role = role_of(t or '')
            if not role or not in_israel(loc or '') or not (u or '').startswith('http') or u in seen:
                continue
            seen.add(u)
            found.append({'title': t, 'company': c['name'], 'url': u, 'location': loc,
                          'source': src, 'found_for': role, 'via_request': True})
            kept += 1
        say('  %-28s %3d open, %d on target  [%s]' % (c['name'][:28], len(rows), kept,
                                                     ', '.join(tried) or 'no source'))
        if not tried:
            none.append(c['name'])
    say('on target: %d. companies with no source at all: %d %s' % (len(found), len(none), none))
    print(json.dumps(found, ensure_ascii=False))


if __name__ == '__main__':
    main()
