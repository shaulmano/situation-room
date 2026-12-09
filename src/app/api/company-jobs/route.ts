import { NextResponse, type NextRequest } from 'next/server';
import { serverClient } from '@/lib/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/**
 * 9.12.2026, שאול: "כפתור בדוק אם יש משרה", גם בחברה שלא פרסמה לך. הבדיקה רצה בלחיצה ובודקת, לפי הסדר:
 *  1. מה שהסורקים כבר מצאו בחברה ב-45 הימים האחרונים (מסד, מיידי).
 *  2. ממשק ציבורי של מערכת הגיוס: Lever לפי המזהה במאגר, ולפי קישורי Greenhouse, Lever ו-Ashby שנמצאו בדף הקריירה.
 *  3. דף הקריירה של החברה עצמה: קישורים שהטקסט שלהם נראה כתפקיד שמתאים לשאול.
 * **גוגל לא נבדק**: נמדד ב-14.11 שהוא לא עונה לשרתים (מסך "הפעל JavaScript"), ולכן חיפוש בוליאני אפשרי רק מהחיפוש המתוזמן.
 * דף קריירה שנבנה ב-JavaScript מחזיר ריק, והתשובה אומרת את זה במקום להכריז "אין משרות".
 */
const ROLE = /\b(project|program|delivery|release|pmo|qa|quality|test(?:ing)?|tpm|operations)\b.{0,40}\b(manager|director|lead|head|leader|vp)\b|\b(manager|director|head|lead|vp)\b.{0,40}\b(project|program|delivery|release|qa|quality|pmo)\b|\bPMO\b|\bTPM\b|מנהל[ת]?\s.{0,20}(פרויקט|תוכנית|איכות|משלוח)|בדיקות תוכנה|\bQA\b/i;

type Job = { title: string; url: string; source: string; fit?: 'strong' | 'maybe' };
// ---- סיווג כותרת. שאול 9.12.2026: עדיף רעש מפספוס, אבל לא תחומים זרים ולא כותרות שאינן משרה ----
const FOREIGN = /\b(marketing|sales|revops|hr|human resources|people|finance|financial|accounting|accountant|legal|counsel|press|newsroom|partner|partners|partnership|partnerships|associate|recruiter|recruiting|talent|customer success|account executive|business development|procurement|security operations|soc analyst|enablement|academic|academy|student|educator|penetration|researcher|architect|intern|internship|engineer|developer|tester|analyst|specialist|expert|coordinator|administrator|designer|writer|scientist)\b|\b(bangalore|bengaluru|india|usa|united states|uk|london|new york|nyc|boston|austin|texas|california|poland|warsaw|ukraine|germany|berlin|singapore|canada|toronto|australia|sydney|brazil|spain|portugal|romania|bulgaria|serbia|mexico|netherlands|amsterdam|dublin|ireland|paris|france)\b|^(view|learn|read|see|explore|about|contact)\b/i;
const STRONG = /\b(projects?|programs?|programme|delivery|release)\s+(manager|management|lead|director|head|leader)\b|\b(manager|director|head|lead|vp)\s+(of\s+)?(project|projects|program|programs|delivery|release|qa|quality|testing)\b|\bQA\s+(manager|director|lead|head|team|group)\b|\bquality\s+manager\b|\bquality assurance\s+(manager|director|lead|head)\b|\b(PMO|TPM)\b|technical program|מנהל[ת]?\s.{0,20}(פרויקט|תוכנית|תכנית|איכות|שחרור)|בדיקות תוכנה/i;
const WEAK = /\b(project|projects|program|programme|delivery|release|pmo|qa|quality|testing|tpm)\b|פרויקט|תוכנית|תכנית|איכות|בדיקות|שחרור/i;
const SENIOR = /\b(manager|lead|leader(?! in)|director|head|vp|principal)\b|מנהל/i;
const fitOf = (t: string): 'strong' | 'maybe' | undefined => (FOREIGN.test(t) ? undefined : STRONG.test(t) ? 'strong' : (WEAK.test(t) && SENIOR.test(t)) ? 'maybe' : undefined);
type Check = { name: string; status: 'ok' | 'none' | 'blocked' | 'na'; note?: string };

async function get(url: string, ms = 7000): Promise<Response | null> {
  try {
    const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
    const r = await fetch(url, { signal: c.signal, redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (compatible; JobCheck/1.0)', accept: 'text/html,application/json' } });
    clearTimeout(t); return r;
  } catch { return null; }
}

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null);
  const key = typeof b?.companyKey === 'string' ? b.companyKey : '';
  const name = typeof b?.company === 'string' ? b.company.trim() : '';
  if (!name) return NextResponse.json({ error: 'bad request' }, { status: 400 });
  const sb = serverClient();
  const jobs: Job[] = []; const checks: Check[] = [];
  const add = (j: Job) => { if (j.title && !jobs.some((x) => x.url === j.url || x.title === j.title)) jobs.push(j); };

  // 1. מה שכבר נסרק
  const since = new Date(Date.now() - 45 * 864e5).toISOString();
  const { data: mine } = await sb.from('jobs').select('title, url, source, closed_at, dismissed_at')
    .ilike('company', `%${name.replace(/[%_]/g, '')}%`).gte('first_seen', since).is('closed_at', null).limit(60);
  const mineRole = ((mine ?? []) as any[]).filter((j) => !!fitOf(j.title ?? ''));
  mineRole.forEach((j) => add({ title: j.title, url: j.url ?? '', source: `סריקה (${j.source})`, fit: fitOf(j.title) }));
  checks.push({ name: 'מה שהסורקים מצאו', status: mineRole.length ? 'ok' : 'none', note: `${(mine ?? []).length} משרות פתוחות בחברה, ${mineRole.length} מתאימות` });

  // נתוני החברה במאגר
  const { data: co } = key ? await sb.from('companies').select('careers_url, website, lever_id').eq('company_key', key).limit(1) : { data: [] as any[] };
  const c: any = (co ?? [])[0] ?? {};
  const boards: { kind: 'lever' | 'greenhouse' | 'ashby'; slug: string }[] = [];
  if (c.lever_id) boards.push({ kind: 'lever', slug: c.lever_id });

  // 3 (קודם, כי הוא חושף לוחות). דף הקריירה
  const careers: string = c.careers_url || '';
  if (careers) {
    const r = await get(careers);
    if (!r || !r.ok) checks.push({ name: 'דף הקריירה', status: 'blocked', note: r ? `נענה ${r.status}` : 'לא ענה' });
    else {
      const html = (await r.text()).slice(0, 900_000);
      for (const m of html.matchAll(/(?:boards|job-boards)\.greenhouse\.io\/(?:embed\/job_board\?for=)?([a-z0-9_-]+)/gi)) boards.push({ kind: 'greenhouse', slug: m[1] });
      for (const m of html.matchAll(/jobs\.lever\.co\/([a-z0-9_-]+)/gi)) boards.push({ kind: 'lever', slug: m[1] });
      for (const m of html.matchAll(/jobs\.ashbyhq\.com\/([a-z0-9_.-]+)/gi)) boards.push({ kind: 'ashby', slug: m[1] });
      let found = 0;
      for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]{0,200}?)<\/a>/gi)) {
        const text = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (text.length > 4 && text.length < 120 && !!fitOf(text) && /\/(jobs?|careers?|positions?|openings?|apply)\/|comeet\.|greenhouse\.|lever\.co|ashbyhq|workable\.|smartrecruiters|משרה/i.test(m[1])) {
          let href = m[1]; try { href = new URL(href, r.url).href; } catch {}
          add({ title: text, url: href, source: 'דף הקריירה', fit: fitOf(text) }); found++;
        }
      }
      const spa = html.length < 15000 || /id=["']__next["']|id=["']root["']|<noscript/i.test(html) && found === 0;
      checks.push({ name: 'דף הקריירה', status: found ? 'ok' : spa && !boards.length ? 'blocked' : 'none',
        note: found ? `${found} תפקידים מתאימים בקישורים` : spa && !boards.length ? 'הדף נבנה ב-JavaScript ולא ניתן לקריאה מכאן' : 'אין תפקיד מתאים בדף' });
    }
  } else checks.push({ name: 'דף הקריירה', status: 'na', note: 'אין כתובת דף קריירה במאגר' });

  // ניחוש לוח לפי שם החברה והדומיין, כשלא נמצא לוח אחר. Greenhouse מאומת לפי שם הלוח, Lever ו-Ashby מסומנים כניחוש.
  const guessed = new Set<string>();
  if (!boards.length) {
    const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, '');
    const slugs = new Set<string>([norm(name), norm(name.replace(/\b(ltd|inc|ai|technologies|labs|group)\b/gi, ''))]);
    try { if (c.website) slugs.add(norm(new URL(/^https?:/.test(c.website) ? c.website : 'https://' + c.website).hostname.replace(/^www\./, '').split('.')[0])); } catch {}
    for (const sl of [...slugs].filter((x) => x.length > 2).slice(0, 3)) {
      for (const kind of ['greenhouse', 'lever', 'ashby'] as const) { boards.push({ kind, slug: sl }); guessed.add(kind + sl); }
    }
  }

  // 2. מערכות גיוס ציבוריות
  const seen = new Set<string>();
  for (const bd of boards.filter((x) => !seen.has(x.kind + x.slug) && seen.add(x.kind + x.slug)).slice(0, 9)) {
    const url = bd.kind === 'lever' ? `https://api.lever.co/v0/postings/${bd.slug}?mode=json`
      : bd.kind === 'greenhouse' ? `https://boards-api.greenhouse.io/v1/boards/${bd.slug}/jobs`
      : `https://api.ashbyhq.com/posting-api/job-board/${bd.slug}`;
    const r = await get(url);
    if (guessed.has(bd.kind + bd.slug) && (!r || !r.ok)) continue;
    if (!r || !r.ok) { checks.push({ name: `${bd.kind}: ${bd.slug}`, status: 'blocked', note: r ? `נענה ${r.status}` : 'לא ענה' }); continue; }
    const d: any = await r.json().catch(() => null);
    const list: any[] = bd.kind === 'lever' ? (Array.isArray(d) ? d : []) : bd.kind === 'greenhouse' ? (d?.jobs ?? []) : (d?.jobs ?? []);
    if (guessed.has(bd.kind + bd.slug)) {
      if (!list.length) continue;
      if (bd.kind === 'greenhouse') {
        const meta: any = await (await get(`https://boards-api.greenhouse.io/v1/boards/${bd.slug}`))?.json().catch(() => null);
        const bn = String(meta?.name ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const cn = name.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (!bn || !(bn.includes(cn) || cn.includes(bn))) continue;
      }
    }
    const tag = guessed.has(bd.kind + bd.slug) && bd.kind !== 'greenhouse' ? ' (ניחוש לפי שם, לוודא)' : '';
    let hit = 0;
    for (const p of list) {
      const title = p.text ?? p.title ?? '';
      if (fitOf(title)) { add({ title, url: p.hostedUrl ?? p.absolute_url ?? p.jobUrl ?? '', source: bd.kind + tag, fit: fitOf(title) }); hit++; }
    }
    checks.push({ name: `${bd.kind}: ${bd.slug}${tag}`, status: hit ? 'ok' : 'none', note: `${list.length} משרות פתוחות בלוח, ${hit} מתאימות` });
  }
  return NextResponse.json({ jobs: jobs.slice(0, 15), checks });
}
