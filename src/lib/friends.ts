import { companyKey } from '@/lib/contacts';
import { REC, DEV } from '@/lib/clients';
import { loadAliases } from '@/lib/gold';
import { CATEGORY_SHORT, UNKNOWN_SECTOR } from '@/lib/companyInfo';

/**
 * 9.12.2026, שאול: קובייה בדף הבית עם מספר החברים בלינקדאין, ובלחיצה כל הרשימה עם פילוח לפי תחום.
 * "חבר" הוא שורה ב-contacts שאינה פונה נכנסת: ייבוא הקשרים, מי שאישר בקשה (`linkedin_invite`), או סימון ידני.
 * מי שכתב לשאול בלי להיות חבר (`inbound`) נספר רק אם אישר חברות. הספירה חיה, מחושבת בכל טעינה.
 * התחום נגזר מהקטגוריה של החברה ברשם. אין לו תחום כשהחברה לא ברשם או שלא ידועה, והוא מסומן "לא ידוע" ולא מנוחש.
 */
const FRIEND_OR = 'source.is.null,source.in.(linkedin_invite,manual),invite_accepted_at.not.is.null';

export async function friendsCount(sb: any): Promise<number | null> {
  const { count, error } = await sb.from('contacts').select('id', { count: 'exact', head: true }).or(FRIEND_OR).is('friends_hidden_at', null);
  return error ? null : (count ?? 0);
}

export type FriendRow = { id: string; name: string; title: string | null; company: string | null; url: string | null; since: string | null; sector: string; role: string; website: string | null; contactedAt: string | null; lastSentAt: string | null; companyKey: string; job: { status: string; n: number; at: string | null } | null };

/** סוג התפקיד לפי הכותרת. מגייס ו-HR נפרדים, ומנהלי פיתוח לפי אותו ביטוי כמו מסך הלקוחות. */
export function roleOf(title?: string | null): string {
  const t = title ?? '';
  if (DEV.test(t)) return 'מנהלי פיתוח';
  if (/\bhr\b|human resources|people (?:&|and)? ?culture|משאבי אנוש/i.test(t)) return 'HR';
  if (REC.test(t)) return 'מגייסים';
  return 'אחרים';
}

export async function loadFriends(sb: any): Promise<{ rows: FriendRow[]; error?: string; checks?: any[] }> {
  const raw: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from('contacts')
      .select('id, full_name, title, company, company_key, linkedin_url, connected_on, invite_accepted_at, contacted_at, wide_sent_at, first_pitch_at')
      .or(FRIEND_OR).is('friends_hidden_at', null).order('id').range(from, from + 999);
    if (error) return { rows: [], error: error.message };
    raw.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const aliases = await loadAliases(sb);
  const keyOf = (r: any) => { const k = r.company_key || companyKey(r.company); return k ? (aliases.get(k) ?? k) : ''; };
  const keys = [...new Set(raw.flatMap((r) => [keyOf(r), r.company_key].filter(Boolean) as string[]))];
  const cat = new Map<string, string>();
  const site = new Map<string, string>();
  for (let i = 0; i < keys.length; i += 100) {
    const { data } = await sb.from('companies').select('company_key, category, website').in('company_key', keys.slice(i, i + 100));
    for (const c of (data ?? []) as any[]) { if (c.category) cat.set(c.company_key, c.category); if (c.website) site.set(c.company_key, c.website); }
  }
  const checksAll: any[] = [];
  const jobBy = new Map<string, { status: string; n: number; at: string | null }>();
  for (let i = 0; i < keys.length; i += 100) {
    const { data } = await sb.from('company_job_checks').select('company_key, company, status, jobs, checked_at, dismissed_at, closed_urls').in('company_key', keys.slice(i, i + 100));
    for (const j of (data ?? []) as any[]) { checksAll.push(j); }
    for (const j of (data ?? []) as any[]) if (j.status !== 'running') jobBy.set(j.company_key, { status: j.dismissed_at ? 'dismissed' : j.status, n: Array.isArray(j.jobs) ? j.jobs.length : 0, at: j.checked_at });
  }
  const rows = raw.map((r) => {
    const c = cat.get(keyOf(r)) ?? cat.get(r.company_key);
    return {
      id: r.id, name: r.full_name, title: r.title ?? null, company: r.company ?? null, url: r.linkedin_url ?? null,
      since: r.invite_accepted_at ?? r.connected_on ?? null,
      sector: c ? (CATEGORY_SHORT[c] ?? c) : UNKNOWN_SECTOR, role: roleOf(r.title), contactedAt: r.contacted_at ?? null, lastSentAt: [r.contacted_at, r.wide_sent_at, r.first_pitch_at].filter(Boolean).sort().pop() ?? null, website: site.get(keyOf(r)) ?? site.get(r.company_key) ?? null, companyKey: keyOf(r), job: jobBy.get(keyOf(r)) ?? null,
    } as FriendRow;
  }).sort((a, b) => String(b.since ?? '').localeCompare(String(a.since ?? '')));
  return { rows, checks: checksAll };
}

/** חברות שהבדיקה הלילית מצאה בהן משרה מתאימה, עם כמה חברים יש בהן ועוד לא נשלחה להם הודעה. מוצג בראש מסך החברים ובאריח בדף הבית. */
export type FoundCompany = { key: string; company: string; jobs: { title: string; url: string; source: string; fit?: string }[]; friends: number; unsent: number; at: string | null };
export function foundCompanies(rows: FriendRow[], checks: any[]): FoundCompany[] {
  const by = new Map<string, FoundCompany>();
  for (const c of checks) {
    if (c.dismissed_at || c.status !== 'found' || !Array.isArray(c.jobs) || !c.jobs.length) continue;
    const closed = new Set<string>(Array.isArray(c.closed_urls) ? c.closed_urls : []);
    const jobs = c.jobs.filter((j: any) => !closed.has(j.url));
    if (!jobs.length) continue;
    by.set(c.company_key, { key: c.company_key, company: c.company, jobs, friends: 0, unsent: 0, at: c.checked_at ?? null });
  }
  for (const r of rows) {
    const f = by.get(r.companyKey);
    if (!f) continue;
    f.friends++; if (!r.contactedAt) f.unsent++;
  }
  return [...by.values()].filter((f) => f.unsent > 0).sort((a, b) => b.unsent - a.unsent);
}

/** חברות שוויתרת עליהן אחרי שנמצאה בהן משרה, כדי שאפשר יהיה להחזיר. */
export function dismissedCompanies(checks: any[]): { key: string; company: string }[] {
  return checks.filter((c) => c.dismissed_at).map((c) => ({ key: c.company_key as string, company: c.company as string }));
}

/** מה שמוצג בפועל בבלוק "משרה מתאימה": בלי משרות שהוגשו, בלי כפילות כותרת באותה חברה, בלי חברה שנשארה בלי משרות. מקור אחד למסך ולאריח בדף הבית. */
export async function visibleFound(sb: any, rows: FriendRow[], checks: any[]): Promise<FoundCompany[]> {
  const foundAll = foundCompanies(rows, checks);
  const urls = foundAll.flatMap((f) => f.jobs.map((j) => j.url)).filter(Boolean);
  let applied: string[] = [];
  if (urls.length) {
    const { data: js } = await sb.from('jobs').select('id, url').in('url', urls);
    const ids = (js ?? []).map((j: any) => j.id);
    if (ids.length) {
      const { data: ap } = await sb.from('applications').select('job_id').in('job_id', ids);
      const done = new Set((ap ?? []).map((a: any) => a.job_id));
      applied = (js ?? []).filter((j: any) => done.has(j.id)).map((j: any) => j.url);
    }
  }
  const appliedSet = new Set(applied);
  return foundAll
    .map((f) => {
      const seen = new Set<string>();
      return { ...f, jobs: f.jobs.filter((j) => { const k = j.title.trim().toLowerCase(); if (appliedSet.has(j.url) || seen.has(k)) return false; seen.add(k); return true; }) };
    })
    .filter((f) => f.jobs.length > 0);
}

/** מספר החברות שמוצגות בבלוק, באותו חישוב בדיוק של המסך, כדי שהאריח בדף הבית לא יאמר 8 כשהמסך ריק. */
export async function foundCompaniesCount(sb: any): Promise<number | null> {
  try {
    const { rows, checks } = await loadFriends(sb);
    return (await visibleFound(sb, rows, checks ?? [])).length;
  } catch { return null; }
}
