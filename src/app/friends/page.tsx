import { serverClient } from '@/lib/server';
import { loadFriends, foundCompanies, dismissedCompanies } from '@/lib/friends';
import FriendsView from '@/components/FriendsView';

export const dynamic = 'force-dynamic';

export default async function Page({ searchParams }: { searchParams?: { found?: string } }) {
  const focus = searchParams?.found === '1';
  const sb = serverClient();
  const { rows, error, checks } = await loadFriends(sb);
  const foundAll = foundCompanies(rows, checks ?? []);
  // אילו משרות מהבלוק כבר סומנו כהוגשו: לפי הכתובת ב-jobs ואז שורת הגשה על המזהה שלה.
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
  // משרה שהוגשה יוצאת מהרשימה, וחברה בלי משרות שנשארו יוצאת איתה. אותה כותרת פעמיים באותה חברה היא משרה אחת.
  const appliedSet = new Set(applied);
  const found = foundAll
    .map((f) => {
      const seen = new Set<string>();
      return { ...f, jobs: f.jobs.filter((j) => { const k = j.title.trim().toLowerCase(); if (appliedSet.has(j.url) || seen.has(k)) return false; seen.add(k); return true; }) };
    })
    .filter((f) => f.jobs.length > 0);
  // איפה החברה: רק מה שיש במאגר החברות (עיר ישראלית ואתר). בסיס החברה עצמו אינו במסד, ולכן לא מנחשים אותו.
  const where: Record<string, { city: string | null; website: string | null }> = {};
  const fk = found.map((f) => f.key);
  if (fk.length) {
    const { data: cs } = await sb.from('companies').select('company_key, city, website').in('company_key', fk);
    for (const c of (cs ?? []) as any[]) where[c.company_key] = { city: c.city ?? null, website: c.website ?? null };
  }
  return (
    <>
      <div className="hx-top"><h1>{focus ? 'משרות בחברות של חברים' : 'החברים שלי בלינקדאין'}</h1><span className="mut">{focus ? 'חברות שנמצאה בהן משרה מתאימה וחברים שעוד לא כתבת להם. מהחדש לישן' : `${rows.length} חברים, לפי תחום החברה שבה הם עובדים`}</span></div>
      {error && <div className="hx-err">שגיאה בשליפה: {error}</div>}
      <FriendsView rows={rows} found={found} where={where} skipped={dismissedCompanies(checks ?? [])} focus={focus} />
    </>
  );
}
