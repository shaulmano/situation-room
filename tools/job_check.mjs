// בודק בדפדפן אמיתי אם יש בחברה משרה מתאימה. רץ על הראנר מתוך jobcheck.yml.
// שימוש: node tools/job_check.mjs <out.json> <company> <url> [<url>...]
// קורא משני מקורות: בקשות JSON שהדף עצמו שולח (רוב מערכות הגיוס), וה-DOM אחרי שהדף נטען.
// "none" נכתב רק כשנקראו משרות בפועל ואף אחת לא מתאימה. דף שלא נקראה בו אף משרה הוא "unread", לא "אין משרות".
import { chromium } from 'playwright';
import fs from 'node:fs';

const [out, company, ...urls] = process.argv.slice(2);
const ROLE = /\b(project|program|delivery|release|pmo|qa|quality|test(?:ing)?|tpm|operations)\b.{0,40}\b(manager|director|lead|head|leader|vp)\b|\b(manager|director|head|lead|vp)\b.{0,40}\b(project|program|delivery|release|qa|quality|pmo)\b|\bPMO\b|\bTPM\b|מנהל[ת]?\s.{0,20}(פרויקט|תוכנית|איכות|משלוח)|בדיקות תוכנה|\bQA\b/i;
// קישור למשרה: נתיב עם job/position/opening או מערכת גיוס מוכרת. קישור למוצר או לכתבה לא נחשב.
const JOBLINK = /\/(jobs?|careers?|positions?|openings?|vacanc|apply|o)\/|[?&](gh_jid|lever-source|jobId)=|comeet\.|greenhouse\.|lever\.co|ashbyhq|workable\.|smartrecruiters|breezy|teamtailor|recruitee|bamboohr|myworkdayjobs|jobvite|icims|משרה|משרות/i;
// ---- סיווג כותרת. שאול 9.12.2026: עדיף רעש מפספוס, אבל לא תחומים זרים ולא כותרות שאינן משרה ----
const FOREIGN = /\b(marketing|sales|revops|hr|human resources|people|finance|financial|accounting|accountant|legal|counsel|press|newsroom|partner|partners|partnership|partnerships|associate|recruiter|recruiting|talent|customer success|account executive|business development|procurement|security operations|soc analyst|enablement|academic|academy|student|educator|penetration|researcher|architect|intern|internship|engineer|developer|tester|analyst|specialist|expert|coordinator|administrator|designer|writer|scientist)\b|\b(bangalore|bengaluru|india|usa|united states|uk|london|new york|nyc|boston|austin|texas|california|poland|warsaw|ukraine|germany|berlin|singapore|canada|toronto|australia|sydney|brazil|spain|portugal|romania|bulgaria|serbia|mexico|netherlands|amsterdam|dublin|ireland|paris|france)\b|^(view|learn|read|see|explore|about|contact)\b/i;
const STRONG = /\b(projects?|programs?|programme|delivery|release)\s+(manager|management|lead|director|head|leader)\b|\b(manager|director|head|lead|vp)\s+(of\s+)?(project|projects|program|programs|delivery|release|qa|quality|testing)\b|\bQA\s+(manager|director|lead|head|team|group)\b|\bquality\s+manager\b|\bquality assurance\s+(manager|director|lead|head)\b|\b(PMO|TPM)\b|technical program|מנהל[ת]?\s.{0,20}(פרויקט|תוכנית|תכנית|איכות|שחרור)|בדיקות תוכנה/i;
const WEAK = /\b(project|projects|program|programme|delivery|release|pmo|qa|quality|testing|tpm)\b|פרויקט|תוכנית|תכנית|איכות|בדיקות|שחרור/i;
const SENIOR = /\b(manager|lead|leader(?! in)|director|head|vp|principal)\b|מנהל/i;
const fitOf = (t) => (FOREIGN.test(t) ? null : STRONG.test(t) ? 'strong' : (WEAK.test(t) && SENIOR.test(t)) ? 'maybe' : null);
const TITLE_KEYS = ['title', 'jobTitle', 'job_title', 'positionName', 'text', 'name', 'position'];

// ---- כל חברה נבדקת בפונקציה אחת, כדי שאותו קוד ישרת בדיקה בודדת וריצת לילה ----
async function checkCompany(browser, company, urls) {
  const found = new Map();
  let curPage = '';
  let seen = 0;
  const notes = [];

  function walk(node, base, depth = 0) {
    if (depth > 6 || !node) return;
    if (Array.isArray(node)) {
      const objs = node.filter((x) => x && typeof x === 'object' && !Array.isArray(x));
      if (objs.length >= 2) {
        for (const o of objs) {
          const k = TITLE_KEYS.find((k) => typeof o[k] === 'string' && o[k].length > 3 && o[k].length < 140);
          if (!k) continue;
          const looksJob = ['location', 'department', 'url', 'absolute_url', 'hostedUrl', 'applyUrl', 'id', 'uid', 'externalPath', 'jobId'].some((f) => f in o);
          if (!looksJob) continue;
          seen++;
          const t = o[k];
          if (fitOf(t)) {
            // בלי שדה כתובת במשרה, הקישור הוא דף הקריירה שממנו נקרא. לא כתובת ה-API: מחרוזת ריקה מתיישבת על כתובת הבסיס.
            const raw = o.absolute_url || o.hostedUrl || o.applyUrl || o.url || o.jobUrl || o.externalPath || '';
            let link = curPage;
            if (raw) { try { link = new URL(raw, curPage || base).href; } catch { link = curPage; } }
            if (!found.has(t)) found.set(t, { title: t, url: link, source: 'דפדפן (רשת)', fit: fitOf(t) });
          }
        }
      }
      node.forEach((x) => walk(x, base, depth + 1));
    } else if (typeof node === 'object') {
      Object.values(node).forEach((x) => walk(x, base, depth + 1));
    }
  }

  const ctx = await browser.newContext({ locale: 'en-US', userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36' });
  try {
    for (const url of urls.filter(Boolean).slice(0, 3)) {
      curPage = url;
      const page = await ctx.newPage();
      page.on('response', async (r) => {
        try {
          const ct = r.headers()['content-type'] || '';
          if (!ct.includes('json') || r.status() !== 200) return;
          const body = await r.text();
          if (body.length > 3_000_000) return;
          walk(JSON.parse(body), r.url());
        } catch {}
      });
      try {
        const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });
        await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
        for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, 2500); await page.waitForTimeout(700); }
        const title = await page.title();
        if (/just a moment|attention required|access denied/i.test(title) || (resp && resp.status() === 403)) {
          notes.push(`${url}: חסום (${resp ? resp.status() : '?'})`); await page.close(); continue;
        }
        for (const fr of page.frames()) {
          const items = await fr.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => ({ t: (a.innerText || a.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim(), h: a.href }))).catch(() => []);
          for (const it of items) {
            if (it.t.length > 4 && it.t.length < 140) {
              if (/job|career|position|opening|apply|vacanc|משרה|משרות|קריירה/i.test(it.h + ' ' + it.t)) seen++;
              if (fitOf(it.t) && JOBLINK.test(it.h) && !found.has(it.t)) found.set(it.t, { title: it.t, url: it.h, source: 'דפדפן (דף)', fit: fitOf(it.t) });
            }
          }
        }
        notes.push(`${url}: נקרא`);
      } catch (e) {
        notes.push(`${url}: ${String(e.message || e).slice(0, 80)}`);
      }
      await page.close().catch(() => {});
      if (found.size) break;
    }
  } finally {
    await ctx.close().catch(() => {});
  }
  const seenUrl = new Set();
  const jobs = [...found.values()].filter((j) => { const k = (j.url || '').split('#')[0].split(':title')[0]; if (!/\d/.test(k) || !k) return true; if (seenUrl.has(k)) return false; seenUrl.add(k); return true; }).sort((a, b) => (a.fit === 'strong' ? 0 : 1) - (b.fit === 'strong' ? 0 : 1)).slice(0, 15);
  return { status: jobs.length ? 'found' : seen >= 3 ? 'none' : 'unread', jobs, seen, note: `${notes.join(' | ')} | נקראו ${seen} פריטי משרה` };
}

const browser = await chromium.launch();
try {
  if (process.argv[2] === '--batch') {
    // node tools/job_check.mjs --batch in.json out.json : [{key, company, urls[]}] -> [{key, company, ...result}]
    const list = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
    const res = [];
    for (const it of list) {
      const r = await Promise.race([
        checkCompany(browser, it.company, it.urls),
        new Promise((ok) => setTimeout(() => ok({ status: 'unread', jobs: [], seen: 0, note: 'חריגה מזמן הבדיקה' }), 70000)),
      ]).catch((e) => ({ status: 'unread', jobs: [], seen: 0, note: String(e).slice(0, 80) }));
      res.push({ key: it.key, company: it.company, ...r });
      console.log(it.company, r.status, r.jobs.length);
      fs.writeFileSync(process.argv[4], JSON.stringify(res));
    }
  } else {
    const r = await checkCompany(browser, company, urls);
    fs.writeFileSync(out, JSON.stringify(r));
    console.log(JSON.stringify({ company, status: r.status, jobs: r.jobs.length, seen: r.seen }));
  }
} finally {
  await browser.close();
}
