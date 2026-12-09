import { loadBlacklist, isBlacklisted } from '@/lib/blacklist';
import { companyKey, contactsByCompanyKeys, peopleAtCompanyHref } from '@/lib/contacts';
import { loadAliases, goldConnectNote } from '@/lib/gold';
import { loadApplied } from '@/lib/priorApplication';
import { israelDayStart } from '@/lib/wideReach';
import { sectorPriority } from '@/lib/companyInfo';

/**
 * מגייסים לפי משרה: חברות עם משרה פתוחה שמתאימה לשאול ובלי אף איש קשר שלו.
 *
 * 26.11.2026. שאול: "איך אני מגדיל את כמות האנשים הרלוונטיים, מגייסות
 * ו-HR". המדידה: הגשה קרה 0.4% מול 7% דרך מכר, ולכן הצעד הוא בקשת חברות
 * עם הערה על משרה אמיתית. **אין כאן גריפה:** קישור לחיפוש בלינקדאין ושם
 * אף אדם לא נשמר. 10 ביום, וגם ויתור נספר, כמו בפנייה הרחבה.
 * נמדד כאן אחרי שבועיים: אם אף אחד לא מאשר, מורידים.
 */
export const JOB_CONNECT_DAILY = 10;

export type Sector = 'saas' | 'cyber' | 'fintech' | 'it';
export const SECTOR_LABEL: Record<Sector, string> = {
  saas: 'SaaS', cyber: 'סייבר', fintech: 'פינטק', it: 'IT ארגוני',
};

// 26.11.2026. שאול ביקש לסנן לפי SaaS, סייבר, פינטק ו-IT ארגוני. אין במסד
// שדה תחום לחברה, ולכן הסיווג נגזר מכאן, מהכותרת, שם החברה ותחילת התיאור.
// **זה ניחוש ולא עובדה**: משרה יכולה לשאת כמה תגיות, ומי שלא תפסה אף אחת
// מסומנת "לא סווג" ונשארת ברשימה. חישוב בזמן ההצגה, לא נשמר.
const SECTOR_RE: Record<Sector, RegExp> = {
  cyber: /\b(cyber|infosec|siem|soc analyst|threat|endpoint|firewall|zero.?trust|ransomware|appsec|devsecops|iam|identity security|security (?:platform|company|solution))\b|סייבר|אבטחת מידע|אבטחת סייבר/i,
  fintech: /\b(fintech|insurtech|payments?|neobank|banking|lending|brokerage|trading platform|acquiring|wallet|blockchain|crypto|credit|wealth|regtech)\b|פינטק|תשלומים|פיננסי|סליקה|ביטוח דיגיטלי/i,
  saas: /\b(saas|software as a service|multi.?tenant|cloud.?based platform|b2b platform|subscription)\b/i,
  it: /\b(enterprise it|it manager|it operations|service desk|helpdesk|itsm|erp|sap|active directory|microsoft 365|digital transformation|system integrator|infrastructure manager)\b|מערכות מידע|ארגוני|אינטגרטור|תשתיות it|דסק שירות|העברת ענן/i,
};
export function classifySectors(text: string): Sector[] {
  return (Object.keys(SECTOR_RE) as Sector[]).filter((k) => SECTOR_RE[k].test(text));
}

export type JobConnectRow = {
  key: string; company: string; jobId: string; jobTitle: string; jobUrl: string | null;
  searchHref: string; note: string; ageDays: number; sectors: Sector[];
  // 6.12.2026: גודל, תחום ומיקום. מהמאגר כשהחברה בו, ואחרת null ("לא ידוע"). לא מנחשים.
  sizeRange: string | null; category: string | null; location: string | null;
  website: string | null; prio: number;
};

export async function loadJobConnect(sb: any): Promise<{ rows: JobConnectRow[]; left: number; done: number; error?: string }> {
  const dayStart = israelDayStart();
  const [{ data: asks, error: asksErr }, { rows: applied }, aliases] = await Promise.all([
    sb.from('job_connect_asks').select('company_key, asked_at, skipped_at'),
    loadApplied(sb),
    loadAliases(sb),
  ]);
  if (asksErr) return { rows: [], left: 0, done: 0, error: asksErr.message };

  const decided = new Set((asks ?? []).map((a: any) => a.company_key));
  const done = (asks ?? []).filter((a: any) =>
    (a.asked_at && a.asked_at >= dayStart) || (a.skipped_at && a.skipped_at >= dayStart)).length;
  const left = Math.max(0, JOB_CONNECT_DAILY - done);
  if (left === 0) return { rows: [], left, done };

  const keyOf = (name?: string | null) => { const k = companyKey(name); return k ? (aliases.get(k) ?? k) : ''; };
  const appliedIds = new Set(applied.map((a: any) => a.job_id).filter(Boolean));
  const appliedCos = new Set(applied.map((a: any) => keyOf((a as any).jobs?.company)).filter(Boolean));

  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const { data: ms, error } = await sb.from('matches')
    .select('score, jobs!inner(id, title, company, url, location, first_seen, on_target, dismissed_at, closed_at)')
    .eq('jobs.on_target', true).is('jobs.dismissed_at', null).is('jobs.closed_at', null)
    .gte('jobs.first_seen', since)
    .order('score', { ascending: false })
    .limit(900);
  if (error) return { rows: [], left, done, error: error.message };

  const bl = await loadBlacklist(sb);
  const bestByCo = new Map<string, any>();
  for (const m of (ms ?? []) as any[]) {
    const j = m.jobs; if (!j?.id || appliedIds.has(j.id)) continue;
    const k = keyOf(j.company);
    if (isBlacklisted(bl, j.company, k)) continue;
    if (!k || decided.has(k) || appliedCos.has(k)) continue;
    const cur = bestByCo.get(k);
    if (!cur || cur.score < m.score) bestByCo.set(k, m);
  }

  const known = await contactsByCompanyKeys(sb, [...bestByCo.keys()], 'company_key, left_company_at');
  const hasContact = new Set(known.filter((c: any) => !c.left_company_at).map((c: any) => c.company_key));

  // כל המועמדות, לא רק `left`: הסינון לפי תחום נעשה בצד הלקוח, והמכסה
  // מוחלת אחריו. תחילת התיאור נשלפת רק למי שנשאר, לסיווג.
  // 9.12.2026: נתוני החברה נשלפים לפני הבחירה של 80, כי עדיפות לסייבר ול-SaaS משפיעה על מי נכנס.
  const all = [...bestByCo.entries()].filter(([k]) => !hasContact.has(k));
  const compBy = new Map<string, any>();
  const ckeys = [...new Set(all.flatMap(([k, m]) => [k, companyKey(m.jobs.company)].filter(Boolean) as string[]))];
  for (let i = 0; i < ckeys.length; i += 100) {
    const { data: cs } = await sb.from('companies').select('company_key, size_range, category, city, website').in('company_key', ckeys.slice(i, i + 100));
    for (const c of (cs ?? []) as any[]) compBy.set(c.company_key, c);
  }
  const compOf = (k: string, j: any) => compBy.get(k) ?? compBy.get(companyKey(j.company));
  const prioOf = (k: string, m: any) => sectorPriority(compOf(k, m.jobs)?.category);
  const cands = all
    .sort((a, b) => prioOf(a[0], a[1]) - prioOf(b[0], b[1]) || b[1].score - a[1].score)
    .slice(0, 80)
    // עדיפות, ובתוכה מהחדש לישן לפי תאריך המשרה (27.11.2026).
    .sort((a, b) => prioOf(a[0], a[1]) - prioOf(b[0], b[1]) || String(b[1].jobs.first_seen ?? '').localeCompare(String(a[1].jobs.first_seen ?? '')));
  const descById = new Map<string, string>();
  const ids = cands.map(([, m]) => m.jobs.id);
  for (let i = 0; i < ids.length; i += 40) {
    const { data: ds } = await sb.from('jobs').select('id, description').in('id', ids.slice(i, i + 40));
    for (const d of (ds ?? []) as any[]) descById.set(d.id, String(d.description ?? '').slice(0, 3000));
  }

  const rows = cands
    .map(([k, m]) => {
      const j = m.jobs;
      return {
        sectors: classifySectors(`${j.company} ${j.title} ${descById.get(j.id) ?? ''}`),
        ...(() => { const c = compOf(k, j); return { sizeRange: c?.size_range ?? null, category: c?.category ?? null, location: j.location || c?.city || null, website: c?.website ?? null, prio: sectorPriority(c?.category) }; })(),
        key: k, company: j.company, jobId: j.id, jobTitle: j.title, jobUrl: j.url ?? null,
        searchHref: peopleAtCompanyHref(j.company, 'recruiter') ?? '',
        note: goldConnectNote({ name: '', company: j.company, jobTitle: j.title }),
        ageDays: Math.max(0, Math.round((Date.now() - new Date(j.first_seen).getTime()) / 864e5)),
      } as JobConnectRow;
    });
  return { rows, left, done };
}
