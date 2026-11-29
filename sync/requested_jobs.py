"""משרות פתוחות בחברות של מגייסות שביקשו מהן חברות.

29.11.2026. שאול: "כל יום אני מבקש חברות ממגייסות. תעבור על החברה של כל
מגייסת, ותחפש משרות אצלם באתר הבית או דרך לינקדאין. תתייג: נמצאה על ידי
בקשת חברות."

    python sync/requested_jobs.py [ימים אחורה, ברירת מחדל 14] [מקסימום חברות לריצה, 50]

stdout הוא JSON נקי לצינור אל `seo_jobs.py`, והאבחון ל-stderr. כל שורה
נושאת `via_request`, ו-seo_jobs כותב אותה בלי להדליק את דגל הרדאר.

**מקורות לכל חברה, לפי הסדר:** לוח מערכת גיוס ידוע (`company_ats`), ניחוש
טוקן ב-Greenhouse, Lever, Ashby ו-SmartRecruiters, ודף הקריירה של החברה
(Comeet או Greenhouse מוטמע), ולינקדאין: חיפוש לפי שם החברה, ורק שורות
שהחברה שלהן זהה לשם שחיפשנו. **דף קריירה שנטען בג'אווהסקריפט מחזיר אפס
משרות, וזה לא "אין משרות"**: הדוח סופר אותו כחברה שלא נקראה.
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
import html as _html                                          # noqa: E402
import time                                                   # noqa: E402
from urllib.parse import quote                                # noqa: E402


def _norm(n):
    n = re.sub(r'[^a-z0-9 ]', ' ', _html.unescape(n or '').lower())
    n = re.sub(r'\b(ltd|inc|llc|limited|technologies|technology|israel|group|systems|ai)\b', ' ', n)
    return re.sub(r'\s+', '', n)


def linkedin_rows(name):
    """משרות בלינקדאין שהחברה שלהן זהה לשם. חיפוש אורח, בלי התחברות."""
    url = ('https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search'
           '?keywords=%s&location=Israel&start=0&count=50' % quote(name))
    html = None
    for wait in (0, 15, 30):
        time.sleep(wait)
        code, body = fetch(url)
        if code == 200:
            html = body
            break
        if code != 429:
            return None
    if html is None:
        return None
    out = []
    for card in re.split(r'<li>', html)[1:]:
        t = re.search(r'base-search-card__title[^>]*>\s*([^<]+?)\s*<', card)
        co = re.search(r'base-search-card__subtitle[^>]*>(?:\s*<a[^>]*>)?\s*([^<]+?)\s*<', card)
        lo = re.search(r'job-search-card__location[^>]*>\s*([^<]+?)\s*<', card)
        href = re.search(r'base-card__full-link[^>]*href="([^"?]+)', card)
        if not (t and co and href):
            continue
        if _norm(co.group(1)) != _norm(name):
            continue
        out.append((_html.unescape(t.group(1)), href.group(1), _html.unescape(lo.group(1)) if lo else '', 'LinkedIn'))
    return out


def say(*a):
    print(*a, file=sys.stderr)


# ------------------------------------------------------------ real browser
# 29.11.2026. שאול: "אין מצב שאתה אומר לי נכשל, כי אם אני נכנס ידנית אתה
# יכול לעשות את זה בסקריפט." דף קריירה שנטען בג'אווהסקריפט מחזיר אפס
# משרות לקריאת HTML, ולכן הוא נפתח בכרום אמיתי, וקוראים את מה שמוצג.
_PW = {}
_ATS_HOSTS = ('comeet.com', 'greenhouse.io', 'lever.co', 'ashbyhq.com', 'workable.com',
              'bamboohr.com', 'teamtailor.com', 'breezy.hr', 'recruitee.com',
              'personio.', 'smartrecruiters.com', 'jobvite.com', 'myworkdayjobs.com')
_FOREIGN = ('usa', 'united states', 'new york', 'london', 'germany', 'berlin', 'india',
            'canada', 'toronto', 'singapore', 'united kingdom', 'poland', 'france', 'paris',
            'austin', 'boston', 'san francisco', 'remote - us', 'ireland', 'dublin')
_JS_ANCHORS = """() => [...document.querySelectorAll('a[href]')].map(a => ({
    text: (a.innerText || a.getAttribute('aria-label') || '').trim().split('\\n')[0].slice(0, 160),
    href: a.href,
    ctx: ((a.closest('li,tr,article,[class*=job],[class*=position],[class*=card]') || a.parentElement || a).innerText || '').slice(0, 400)
}))"""


def _page():
    if 'page' not in _PW:
        from playwright.sync_api import sync_playwright
        pw = sync_playwright().start()
        br = pw.chromium.launch()
        _PW['pw'], _PW['br'] = pw, br
        _PW['page'] = br.new_page(user_agent=(
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
            '(KHTML, like Gecko) Chrome/136.0 Safari/537.36'))
    return _PW['page']


def _anchors(url):
    pg = _page()
    pg.goto(url, wait_until='networkidle', timeout=45000)
    pg.wait_for_timeout(2500)
    return pg.evaluate(_JS_ANCHORS)


def browser_rows(url):
    """משרות מדף קריירה מרונדר. (rows, note). location נלקח מהקשר הקישור."""
    seen_pages, rows, note = set(), [], []
    queue = [url]
    while queue and len(seen_pages) < 3:
        u = queue.pop(0)
        if u in seen_pages:
            continue
        seen_pages.add(u)
        try:
            anchors = _anchors(u)
        except Exception as e:
            note.append('browser failed on %s: %s' % (u[:50], str(e)[:60]))
            continue
        hit = 0
        for a in anchors:
            title = (a.get('text') or '').strip()
            href = (a.get('href') or '').split('#')[0]
            ctx = a.get('ctx') or ''
            if not href.startswith('http') or not role_of(title):
                continue
            low = ctx.lower()
            if not in_israel(ctx) and any(f in low for f in _FOREIGN):
                continue
            rows.append((title, href, ctx.replace('\n', ' ')[:120] or 'Israel', 'Careers'))
            hit += 1
        note.append('browser %s: %d anchors, %d on target' % (u[:40], len(anchors), hit))
        if not hit:
            for a in anchors:
                h = a.get('href') or ''
                if any(x in h for x in _ATS_HOSTS) and h not in seen_pages and len(queue) < 2:
                    queue.append(h)
    return rows, note


def close_browser():
    for k in ('br', 'pw'):
        try:
            _PW[k].close() if k == 'br' else _PW[k].stop()
        except Exception:
            pass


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
    # 3. לוח Comeet לפי המזהה שבמאגר החברות
    if not out and c.get('comeet_id'):
        board = 'https://www.comeet.com/jobs/' + c['comeet_id']
        try:
            code, html = fetch(board)
            pos = comeet_positions(html) if code == 200 else []
            for p in pos:
                out.append((p['title'], p.get('url') or comeet_job_url(board, p['title'], p['uid']),
                            p['location'], 'Comeet'))
            tried.append('comeet board (%d positions)' % len(pos))
        except Exception as e:
            tried.append('comeet board failed: %s' % e)
    # 4. דף הקריירה של החברה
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
                        out.append((p['title'], p.get('url') or comeet_job_url(board, p['title'], p['uid']),
                                    p['location'], 'Comeet'))
                    tried.append('comeet')
                else:
                    pos = comeet_positions(html) or greenhouse_positions(html)
                    for p in pos:
                        out.append((p['title'], p.get('url') or p['uid'], p['location'], 'Careers'))
                    tried.append('careers page (%d positions)' % len(pos))
            else:
                tried.append('careers page HTTP %s' % code)
        except Exception as e:
            tried.append('careers page failed: %s' % e)
    # 5. כרום אמיתי על דף הקריירה, כשה-HTML לא החזיר משרות
    if not out and c.get('careers_url'):
        try:
            rws, note = browser_rows(c['careers_url'])
            out += rws
            tried += note
        except Exception as e:
            tried.append('browser unavailable: %s' % str(e)[:60])
    # 6. לינקדאין, כשלא נקרא שום לוח
    if not out:
        li = linkedin_rows(c['name'])
        tried.append('linkedin (%s)' % ('blocked' if li is None else '%d' % len(li)))
        out += li or []
    return out, tried


def main():
    days = int(sys.argv[1]) if len(sys.argv) > 1 else 14
    cap = int(sys.argv[2]) if len(sys.argv) > 2 else 50
    comps = sql(
        "select c.id, c.name, c.website, c.careers_url, c.comeet_id, max(g.contacted_at) as last_req "
        "from gold_recruiters g join companies c on c.id = g.company_id "
        "where g.contacted_at >= now() - interval '%d days' "
        "group by c.id, c.name, c.website, c.careers_url, c.comeet_id "
        "order by max(g.contacted_at) desc" % days) or []
    total = len(comps)
    if total > cap:
        # 29.11.2026: הטריים תמיד נבדקים, והשאר מתחלפים לפי היום, כך שכל חברה
        # בחלון נבדקת תוך כמה ימים גם כשיש יותר מ-cap חברות.
        import datetime
        fresh_n = cap // 2
        rest = comps[fresh_n:]
        take = cap - fresh_n
        off = (datetime.date.today().toordinal() * take) % len(rest)
        rot = (rest + rest)[off:off + take]
        comps = comps[:fresh_n] + rot
    say('companies asked in the last %d day(s): %d, checking %d today' % (days, total, len(comps)))
    found, none = [], []
    for c in comps:
        try:
            rows, tried = board_rows(c)
        except Exception as e:
            # חברה אחת שנכשלה לא מפילה את הריצה, והיא מדווחת כלא נקראה.
            say('  %-28s FAILED: %s: %s' % (c['name'][:28], type(e).__name__, e))
            rows, tried = [], ['failed']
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
        if not rows:
            none.append(c['name'])
    close_browser()
    say('on target: %d. companies where no source returned any posting (not the same as no jobs): %d %s' % (len(found), len(none), none))
    print(json.dumps(found, ensure_ascii=False))


if __name__ == '__main__':
    main()
